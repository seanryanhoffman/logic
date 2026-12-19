// The Supabase project the app syncs to. Both values are public by design: the publishable key
// only lets a signed-in person reach their own rows, which the database's row-level security
// enforces (supabase/migrations/). Empty means sync is switched off and the app says so.
// A build can also set them with VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.
const URL = '';
const KEY = '';

export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || URL;
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || KEY;
export const syncConfigured = (): boolean => Boolean(SUPABASE_URL && SUPABASE_KEY);
