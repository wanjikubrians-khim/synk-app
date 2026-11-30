import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: NextRequest) {
  try {
    const { username, spaceId } = await req.json();

    if (!username || !spaceId) {
      return NextResponse.json({ error: 'Username and spaceId are required' }, { status: 400 });
    }

    const cleanUsername = username.trim().replace(/^@/, '');
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    // 1. Find user by username (case-insensitive)
    const { data: targetUser, error: findError } = await supabase
      .from('profiles')
      .select('id, username, full_name')
      .ilike('username', cleanUsername)
      .maybeSingle();

    if (findError || !targetUser) {
      return NextResponse.json({ error: `User "@${cleanUsername}" was not found. Please double-check their username.` }, { status: 404 });
    }

    // 2. Check if user is already a member
    const { data: existingMember } = await supabase
      .from('space_members')
      .select('id')
      .eq('space_id', spaceId)
      .eq('user_id', targetUser.id)
      .maybeSingle();

    if (existingMember) {
      return NextResponse.json({ 
        success: true, 
        message: `@${targetUser.username} is already in this space!`,
        user: targetUser 
      });
    }

    // 3. Add to space_members
    const { error: insertError } = await supabase
      .from('space_members')
      .insert({
        space_id: spaceId,
        user_id: targetUser.id,
        role: 'member',
      });

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    // 4. Update partner_name on space if couple space
    const { data: space } = await supabase
      .from('spaces')
      .select('space_type')
      .eq('id', spaceId)
      .maybeSingle();

    if (space?.space_type === 'couple') {
      await supabase
        .from('spaces')
        .update({ partner_name: targetUser.full_name || targetUser.username })
        .eq('id', spaceId);
    }

    return NextResponse.json({
      success: true,
      message: `Added @${targetUser.username}! They can now view and share this space.`,
      user: targetUser,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
