import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { rpcErrorResponse, unauthorized, UUID_RE } from '@/lib/api/errors';

// POST { invitationId } -> decline a pending invite
// POST { spaceId }      -> decline a pending invite for that space, or leave it if already a member
// The acting user always comes from the session, never from the request body.
export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return unauthorized();

  let body: { invitationId?: string; spaceId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  let invitationId = body.invitationId && UUID_RE.test(body.invitationId) ? body.invitationId : null;
  const spaceId = body.spaceId && UUID_RE.test(body.spaceId) ? body.spaceId : null;

  if (!invitationId && spaceId) {
    const { data: inv } = await auth.supabase
      .from('space_invitations')
      .select('id')
      .eq('space_id', spaceId)
      .eq('invited_user_id', auth.user.id)
      .eq('status', 'pending')
      .maybeSingle();
    invitationId = inv?.id ?? null;

    if (!invitationId) {
      const { error } = await auth.supabase.rpc('leave_space', { p_space_id: spaceId });
      if (error) return rpcErrorResponse(error);
      return NextResponse.json({ success: true, status: 'left' });
    }
  }

  if (!invitationId) return NextResponse.json({ error: 'invitationId or spaceId required' }, { status: 400 });

  const { error } = await auth.supabase.rpc('respond_to_invitation', {
    p_invitation_id: invitationId,
    p_accept: false,
  });
  if (error) return rpcErrorResponse(error);
  return NextResponse.json({ success: true, status: 'declined' });
}
