'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, isSupabaseConfigured } from './env';

export { isSupabaseConfigured };

/**
 * Browser client. Session is stored in cookies (not localStorage) so the
 * server (proxy, route handlers) sees the same session and can enforce auth.
 * createBrowserClient is a singleton internally.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createBrowserClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
  : null;
