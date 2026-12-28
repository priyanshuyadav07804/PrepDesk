import { createBrowserClient } from '@supabase/ssr';
import type { Database } from './types';
import { getSupabasePublishableKey, getSupabaseUrl } from './config';

export function createClient() {
  const url = getSupabaseUrl();
  const key = getSupabasePublishableKey();
  if (!url || !key) {
    throw new Error(
      'Supabase client environment variables are missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.'
    );
  }
  return createBrowserClient<Database>(url, key);
}
