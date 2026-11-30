import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: NextRequest) {
  try {
    const { username, identifier, spaceId } = await req.json();
    const targetInput = (identifier || username || '').trim();

    if (!targetInput || !spaceId) {
      return NextResponse.json({ error: 'Username or email and spaceId are required' }, { status: 400 });
    }

    const cleanInput = targetInput.replace(/^@/, '');
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    let targetUser: { id: string; username: string; full_name: string | null } | null = null;

    // 1. First, search profiles by username
    const { data: profileByUsername } = await supabase
      .from('profiles')
      .select('id, username, full_name')
      .ilike('username', cleanInput)
      .maybeSingle();

    if (profileByUsername) {
      targetUser = profileByUsername;
    } else {
      // 2. Try finding by email or username in auth.admin.listUsers()
      try {
        const { data: authData } = await supabase.auth.admin.listUsers();
        const foundAuth = authData?.users?.find(
          (u) =>
            u.email?.toLowerCase() === cleanInput.toLowerCase() ||
            (cleanInput.includes('@') && u.email?.toLowerCase().includes(cleanInput.toLowerCase())) ||
            (u.user_metadata?.username && String(u.user_metadata.username).toLowerCase() === cleanInput.toLowerCase())
        );

        if (foundAuth) {
          // Check if profile exists for foundAuth.id
          const { data: p } = await supabase
            .from('profiles')
            .select('id, username, full_name')
            .eq('id', foundAuth.id)
            .maybeSingle();

          if (p) {
            targetUser = p;
          } else {
            const generatedUsername = (foundAuth.user_metadata?.username as string) ||
              foundAuth.email?.split('@')[0].toLowerCase().replace(/[^a-z0-9_-]/g, '') ||
              'user';
            const fallbackName = (foundAuth.user_metadata?.full_name as string) || generatedUsername;

            const { data: newProfile } = await supabase
              .from('profiles')
              .insert({
                id: foundAuth.id,
                username: generatedUsername,
                full_name: fallbackName,
              })
              .select('id, username, full_name')
              .maybeSingle();

            targetUser = newProfile || { id: foundAuth.id, username: generatedUsername, full_name: fallbackName };
          }
        }
      } catch (authErr) {
        console.error('Error querying auth users for invite:', authErr);
      }
    }

    if (!targetUser) {
      return NextResponse.json({ 
        error: cleanInput.includes('@')
          ? `No account found with email "${cleanInput}". Please ensure they have created an account first.`
          : `That username does not exist. Try searching by their email address to connect easily.`
      }, { status: 404 });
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
