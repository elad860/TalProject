import { createBrowserClient } from "@supabase/ssr";
import { hasSupabaseCredentials } from "@/lib/env-public";

let browserClient: ReturnType<typeof createBrowserClient> | null = null;

/** Singleton browser client — session persisted via cookies (requires middleware). */
export function createBrowserSupabaseClient() {
  if (!hasSupabaseCredentials) return null;
  if (!browserClient) {
    browserClient = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
  }
  return browserClient;
}
