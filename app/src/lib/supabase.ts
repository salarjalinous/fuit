import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Returns a Supabase client when EXPO_PUBLIC_SUPABASE_URL and
 * EXPO_PUBLIC_SUPABASE_ANON_KEY are set, otherwise null (the app then uses the
 * bundled sample catalog).
 *
 * Auth is deliberately not configured yet: sign-in providers and session
 * storage are a pending founder decision. The anon key only grants what
 * row-level security allows: read access to publicly displayed works.
 */
let client: SupabaseClient | null | undefined;

export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  client =
    url && anonKey
      ? createClient(url, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;
  return client;
}
