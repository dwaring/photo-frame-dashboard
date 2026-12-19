import { createClient } from '@supabase/supabase-js';

// Only publishable credentials belong in Vite's browser environment.
let client;
export function getSupabase() {
  if (client) return client;
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Family Credits: Supabase is not configured.');
  if (!key.startsWith('sb_publishable_')) throw new Error('Use a Supabase publishable key in browser configuration.');
  client = createClient(url, key);
  return client;
}
