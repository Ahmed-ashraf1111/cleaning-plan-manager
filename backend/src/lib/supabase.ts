import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';

// Admin client: uses the secret key, bypasses RLS. Backend only.
export const supabaseAdmin = createClient(
  config.SUPABASE_URL,
  config.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

// Anon client: uses the publishable key, used for login and password reset.
export const supabaseAnon = createClient(
  config.SUPABASE_URL,
  config.SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);