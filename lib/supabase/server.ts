import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from './types';
import {
  getSupabasePublishableKey,
  getSupabaseServiceRoleKey,
  getSupabaseUrl,
  QUIZ_IMAGES_BUCKET,
} from './config';

export async function createClient() {
  const url = getSupabaseUrl();
  const key = getSupabasePublishableKey();
  if (!url || !key) {
    throw new Error(
      'Supabase environment variables are missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.'
    );
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Safe to ignore in Server Components where response cookies are read-only
        }
      },
    },
  });
}

export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient can only be called on the server.');
  }
  const url = getSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  if (!url || !serviceKey) {
    return null;
  }
  return createSupabaseClient<Database>(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function getServerDbClient() {
  const admin = createAdminClient();
  if (admin) return admin;
  return createClient();
}

export function extractStoragePathFromUrl(publicUrl: string | null | undefined): string | null {
  if (!publicUrl) return null;
  const baseUrl = getSupabaseUrl();
  if (!baseUrl) return null;
  const marker = `/storage/v1/object/public/${QUIZ_IMAGES_BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  try {
    const urlObj = new URL(publicUrl);
    const expectedOrigin = new URL(baseUrl).origin;
    if (urlObj.origin !== expectedOrigin) return null;
  } catch {
    return null;
  }
  const rawPath = decodeURIComponent(publicUrl.slice(idx + marker.length).split('?')[0] || '');
  if (!rawPath || rawPath.includes('..') || rawPath.startsWith('/')) return null;
  return rawPath;
}
