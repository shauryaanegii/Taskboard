import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

export let configError = null;
if (!url || !key) {
  configError = 'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then restart or redeploy.';
} else if (key.startsWith('sb_secret_')) {
  configError = 'That is a secret key. Use the publishable key, and rotate the secret key you exposed.';
}

export const supabase = configError ? null : createClient(url, key);
