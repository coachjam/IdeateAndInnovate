import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getCanonicalEnv } from "../config/env";

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const env = getCanonicalEnv();
  if (!env.supabaseUrl || !env.supabaseAnonKey) {
    return null;
  }

  let cookieStore: Awaited<ReturnType<typeof cookies>>;
  try {
    cookieStore = await cookies();
  } catch {
    return null;
  }

  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Safe no-op when invoked inside a read-only React Server Component render.
        }
      },
    },
  });
}

export function createSupabaseServiceClient(): SupabaseClient | null {
  const env = getCanonicalEnv();
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    return null;
  }

  return createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
