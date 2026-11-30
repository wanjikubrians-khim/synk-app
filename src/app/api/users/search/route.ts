import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawQ = searchParams.get('q')?.trim() || '';
  const q = rawQ.replace(/^@/, '');

  if (!q || q.length < 2) {
    return NextResponse.json({ users: [] });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: 'Supabase credentials missing' }, { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const resultMap = new Map<string, { id: string; username: string; full_name: string | null; email?: string; avatar_url?: string | null }>();

  // 1. Search profiles by username or full_name
  const { data: profileMatches } = await supabase
    .from('profiles')
    .select('id, username, full_name, avatar_url')
    .or(`username.ilike.%${q}%,full_name.ilike.%${q}%`)
    .limit(10);

  if (profileMatches) {
    for (const p of profileMatches) {
      resultMap.set(p.id, {
        id: p.id,
        username: p.username,
        full_name: p.full_name,
        avatar_url: p.avatar_url,
      });
    }
  }

  // 2. Search auth.users by email using admin client (if service key available)
  try {
    const { data: authData } = await supabase.auth.admin.listUsers();
    if (authData?.users) {
      const qLower = q.toLowerCase();
      const matchedAuth = authData.users.filter(
        (u) => u.email?.toLowerCase().includes(qLower) ||
               (u.user_metadata?.username && String(u.user_metadata.username).toLowerCase().includes(qLower))
      );

      for (const u of matchedAuth) {
        const existing = resultMap.get(u.id);
        if (existing) {
          existing.email = u.email;
        } else {
          // Look up or fallback profile data
          const username = (u.user_metadata?.username as string) || u.email?.split('@')[0] || 'user';
          const full_name = (u.user_metadata?.full_name as string) || username;
          resultMap.set(u.id, {
            id: u.id,
            username,
            full_name,
            email: u.email,
            avatar_url: (u.user_metadata?.avatar_url as string) || null,
          });
        }
      }
    }
  } catch {
    // If admin listing is not permitted with current key, profile matches will still work
  }

  return NextResponse.json({ users: Array.from(resultMap.values()).slice(0, 8) });
}
