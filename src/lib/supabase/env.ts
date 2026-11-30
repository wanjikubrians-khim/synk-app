// Single source of truth for Supabase env vars (browser-safe values only).
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL &&
    SUPABASE_PUBLISHABLE_KEY &&
    !SUPABASE_URL.includes('your-project-id') &&
    !SUPABASE_PUBLISHABLE_KEY.includes('your_key_here') &&
    !SUPABASE_PUBLISHABLE_KEY.includes('your-publishable-key') &&
    !SUPABASE_PUBLISHABLE_KEY.includes('your-anon-public-key')
);
