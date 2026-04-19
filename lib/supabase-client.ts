import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export { hasSupabaseCredentials } from "@/lib/env-public";

/** Browser Supabase client (null if env missing). Safe in Client Components only. */
export const supabase = createBrowserSupabaseClient();
