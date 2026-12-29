/**
 * Shared Supabase client, configured from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
 * @module lib/supabase
 */
import { createClient } from '@supabase/supabase-js';
import { clockSafeFetch, ignoreRedirectExpiry } from './authClock';

ignoreRedirectExpiry();

// Read before the client clears the address. Only a reset email link sets this.
export const recovery = {
  active: new URLSearchParams(globalThis.window?.location.hash.slice(1)).get('type') === 'recovery',
};

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  { global: { fetch: clockSafeFetch } }
);
supabase.auth.onAuthStateChange(event => {
  if (event === 'SIGNED_OUT') recovery.active = false;
});
