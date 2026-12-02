'use client';
import { createApi } from '@littlesteps/api';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY. Copy .env.example to .env.local.');
}

/**
 * Browser client. The anon key is public by design: every table is protected by
 * Row Level Security and every admin action is checked inside a server function.
 */
export const supabase = createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const api = createApi(supabase);

export const PHOTO_BUCKET = 'photos';
