/**
 * OAuth / magic-link / email-confirm / password-recovery callback.
 * Uses @supabase/ssr (not deprecated @supabase/auth-helpers-nextjs).
 * `next` controls post-login redirect, e.g.:
 * - ?next=/login — אימות מייל אחרי הרשמה
 * - ?next=/auth/update-password — אחרי קישור "שכחתי סיסמה" (resetPasswordForEmail)
 */
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { hasSupabaseCredentials } from "@/lib/env-public";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextRaw = url.searchParams.get("next") ?? "/dashboard";
  const next = nextRaw.startsWith("/") ? nextRaw : "/dashboard";

  if (!hasSupabaseCredentials) {
    return NextResponse.redirect(new URL("/login", url.origin));
  }

  if (code) {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(name, value, options),
              );
            } catch {
              /* Server Component cookie scope — session refreshed in middleware */
            }
          },
        },
      },
    );

    // החלפת הקוד ב-session (עוגיות דרך createServerClient)
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const redirectUrl = new URL(next, url.origin);
      if (next === "/login") {
        redirectUrl.searchParams.set("registered", "1");
      }
      return NextResponse.redirect(redirectUrl);
    }
  }

  return NextResponse.redirect(new URL("/login?error=auth", url.origin));
}
