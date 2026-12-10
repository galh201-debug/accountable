import { createClient } from "@supabase/supabase-js";

export interface PublicConfig {
  supabase_url: string;
  supabase_publishable_key: string;
}

/** Supabase's sign-in. It keeps you signed in across reloads and renews the token. */
export function connectSupabase(config: PublicConfig) {
  return createClient(config.supabase_url, config.supabase_publishable_key).auth;
}

export type SupabaseAuth = ReturnType<typeof connectSupabase>;
