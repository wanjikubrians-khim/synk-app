import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { rpcErrorResponse } from '@/lib/api/errors';

interface RateLimitRecord {
  timestamps: number[];
}

// In-memory sliding window fallback for rate limiting
const rateLimitMap = new Map<string, RateLimitRecord>();
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10-minute sliding window
const MAX_REQUESTS_PER_WINDOW = 5; // Max 5 booking requests per 10 minutes per IP

function cleanupOldEntries() {
  const now = Date.now();
  for (const [ip, record] of rateLimitMap.entries()) {
    record.timestamps = record.timestamps.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
    if (record.timestamps.length === 0) {
      rateLimitMap.delete(ip);
    }
  }
}

function getClientIp(req: NextRequest): string {
  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const firstIp = forwardedFor.split(',')[0].trim();
    if (firstIp) return firstIp;
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return '127.0.0.1';
}

async function isRateLimited(ip: string): Promise<boolean> {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  // Distributed rate limit via Upstash Redis REST if configured
  if (upstashUrl && upstashToken) {
    try {
      const key = `ratelimit:book:${ip}`;
      const res = await fetch(`${upstashUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', key],
          ['EXPIRE', key, 600, 'NX'],
        ]),
      });
      if (res.ok) {
        const json = await res.json();
        const count = json[0]?.result;
        if (typeof count === 'number' && count > MAX_REQUESTS_PER_WINDOW) {
          return true;
        }
        return false;
      }
    } catch (err) {
      console.warn('Upstash rate limit check failed, falling back to in-memory window:', err);
    }
  }

  // In-memory fallback
  const now = Date.now();
  cleanupOldEntries();
  const record = rateLimitMap.get(ip) || { timestamps: [] };
  record.timestamps = record.timestamps.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (record.timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    return true;
  }
  record.timestamps.push(now);
  rateLimitMap.set(ip, record);
  return false;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (await isRateLimited(ip)) {
    return NextResponse.json(
      { error: 'Too many booking requests. Please wait a few minutes before trying again.' },
      { status: 429 }
    );
  }

  let body: {
    target_username?: string;
    p_proposer_name?: string;
    p_title?: string;
    p_start?: string;
    p_end?: string;
    p_note?: string | null;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const target_username = String(body.target_username ?? '').trim();
  const p_proposer_name = String(body.p_proposer_name ?? '').trim();
  const p_title = String(body.p_title ?? '').trim();
  const p_start = String(body.p_start ?? '').trim();
  const p_end = String(body.p_end ?? '').trim();
  const p_note = body.p_note ? String(body.p_note).trim() : null;

  if (!target_username) {
    return NextResponse.json({ error: 'Target username is required' }, { status: 400 });
  }
  if (!p_proposer_name || p_proposer_name.length > 80) {
    return NextResponse.json({ error: 'Proposer name must be between 1 and 80 characters' }, { status: 400 });
  }
  if (!p_title || p_title.length > 120) {
    return NextResponse.json({ error: 'Title must be between 1 and 120 characters' }, { status: 400 });
  }
  if (p_note && p_note.length > 500) {
    return NextResponse.json({ error: 'Note must be under 500 characters' }, { status: 400 });
  }

  const startDate = new Date(p_start);
  const endDate = new Date(p_end);
  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    return NextResponse.json({ error: 'Invalid start or end timestamp' }, { status: 400 });
  }
  if (endDate <= startDate) {
    return NextResponse.json({ error: 'End time must be after start time' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Database service unavailable' }, { status: 503 });
  }

  const { data, error } = await supabase.rpc('request_booking', {
    target_username,
    p_proposer_name,
    p_title,
    p_start: startDate.toISOString(),
    p_end: endDate.toISOString(),
    p_note,
  });

  if (error) {
    return rpcErrorResponse(error);
  }

  return NextResponse.json({ success: true, bookingId: data });
}
