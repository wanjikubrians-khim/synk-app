import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { rpcErrorResponse, unauthorized } from '@/lib/api/errors';

// GET ?q= -> up to 8 profiles by username/name prefix, or one by exact email. Never returns emails.
export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return unauthorized();

  const q = (req.nextUrl.searchParams.get('q') || '').trim().replace(/^@/, '').slice(0, 100);
  if (q.length < 2) return NextResponse.json({ users: [] });

  const { data, error } = await auth.supabase.rpc('search_profiles', { p_query: q });
  if (error) return rpcErrorResponse(error);
  return NextResponse.json({ users: data ?? [] });
}
