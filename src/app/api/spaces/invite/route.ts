import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { rpcErrorResponse, unauthorized, UUID_RE } from '@/lib/api/errors';

// POST { identifier | username, spaceId } -> creates a pending invitation (invitee must accept)
export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return unauthorized();

  let body: { identifier?: string; username?: string; spaceId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const identifier = String(body.identifier ?? body.username ?? '').trim().slice(0, 254);
  const spaceId = String(body.spaceId ?? '');
  if (!identifier || !UUID_RE.test(spaceId)) {
    return NextResponse.json({ error: 'Username or email and a valid spaceId are required' }, { status: 400 });
  }

  const { data, error } = await auth.supabase.rpc('invite_to_space', {
    p_space_id: spaceId,
    p_identifier: identifier,
  });
  if (error) return rpcErrorResponse(error);

  const result = data as { status: string; user: { id: string; username: string; full_name: string | null } };
  const handle = `@${result.user.username}`;
  const message =
    result.status === 'already_member'
      ? `${handle} is already in this space.`
      : result.status === 'already_invited'
        ? `${handle} already has a pending invite.`
        : `Invite sent to ${handle}. They will see it next time they open Synk.`;

  return NextResponse.json({ success: true, status: result.status, message, user: result.user });
}
