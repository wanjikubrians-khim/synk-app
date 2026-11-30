import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';

// Only allow same-origin relative redirects (prevents open redirect via ?next=)
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/';
  return raw;
}

/**
 * Handles links from Supabase emails:
 *  - PKCE:        /auth/callback?code=...&next=/
 *  - token hash:  /auth/callback?token_hash=...&type=signup|recovery|email_change|magiclink&next=/
 * Recovery links land on /auth/reset-password.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  let next = safeNext(searchParams.get('next'));
  if (type === 'recovery') next = '/auth/reset-password';

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.redirect(`${origin}/?auth_error=not_configured`);

  let errorMessage: string | null = null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) errorMessage = error.message;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) errorMessage = error.message;
  } else {
    errorMessage = 'missing_code';
  }

  if (errorMessage) {
    return NextResponse.redirect(`${origin}/?auth_error=${encodeURIComponent(errorMessage)}`);
  }
  return NextResponse.redirect(`${origin}${next}`);
}
