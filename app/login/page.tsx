"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { getSiteUrl, hasSupabaseCredentials } from "@/lib/env-public";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetPending, setResetPending] = useState(false);

  const supabase = createBrowserSupabaseClient();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!supabase) {
      setError("חסרות הגדרות Supabase.");
      return;
    }
    setPending(true);
    const { error: signErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setPending(false);
    if (signErr) {
      setError(signErr.message);
      return;
    }
    router.push(nextPath.startsWith("/") ? nextPath : "/dashboard");
    router.refresh();
  };

  const handleForgotPassword = async () => {
    setError(null);
    setResetSent(false);
    if (!email.trim()) {
      setError("הזינו כתובת מייל לשחזור סיסמה.");
      return;
    }
    if (!supabase) {
      setError("חסרות הגדרות Supabase.");
      return;
    }
    setResetPending(true);
    const origin = getSiteUrl();
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${origin}/auth/reset-password`,
    });
    setResetPending(false);
    if (resetErr) {
      setError(resetErr.message);
      return;
    }
    setResetSent(true);
  };

  if (!hasSupabaseCredentials) {
    return (
      <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-6 text-center text-sm text-amber-200">
        יש להגדיר NEXT_PUBLIC_SUPABASE_URL ו-NEXT_PUBLIC_SUPABASE_ANON_KEY
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleLogin} className="space-y-5">
        <label className="block">
          <span className="text-xs font-medium text-slate-400">אימייל</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="auth-input"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-400">סיסמה</span>
          <div className="relative mt-2">
            <input
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="auth-input pe-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute end-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#168db8]/70"
              aria-label={showPassword ? "הסתר סיסמה" : "הצג סיסמה"}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
        </label>
        {searchParams.get("error") === "auth" ? (
          <p className="text-sm text-rose-400">ההתחברות נכשלה. נסו שוב.</p>
        ) : null}
        {searchParams.get("error") === "config" ? (
          <p className="text-sm text-amber-300">
            הגדרות Supabase חסרות. יש להגדיר משתני סביבה לפני כניסה למרחב העבודה.
          </p>
        ) : null}
        {searchParams.get("registered") === "1" ? (
          <p className="text-sm font-semibold text-[#8ec7dc]">נרשמת בהצלחה! ברוך הבא.</p>
        ) : null}
        {error ? <p className="text-sm text-rose-400">{error}</p> : null}
        {resetSent ? (
          <p className="text-sm font-semibold text-[#8ec7dc]">נשלח מייל לשחזור סיסמה (אם החשבון קיים).</p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="auth-primary-btn"
        >
          {pending ? "מתחבר..." : "התחברות"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        משתמש חדש?{" "}
        <Link href="/register" className="font-semibold text-[#8ec7dc] hover:text-[#b2dced]">
          הרשמה כאן
        </Link>
      </p>
      <div className="mt-4 text-center">
        <button
          type="button"
          onClick={handleForgotPassword}
          disabled={resetPending}
          className="text-sm text-slate-500 underline-offset-4 hover:text-slate-300 hover:underline disabled:opacity-50"
        >
          {resetPending ? "שולח..." : "שכחתי סיסמה"}
        </button>
      </div>
    </>
  );
}

export default function LoginPage() {
  return (
    <div className="auth-page" dir="rtl">
      <div className="auth-card">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">התחברות</h1>
        <p className="mt-2 text-sm text-slate-500">כניסה למרחב העבודה</p>
        <div className="mt-8">
          <Suspense fallback={<p className="text-sm text-slate-500">טוען...</p>}>
            <LoginForm />
          </Suspense>
        </div>
        <p className="mt-8 text-center text-xs text-slate-600">
          <Link href="/" className="text-slate-500 hover:text-slate-400">
            חזרה לדף הבית
          </Link>
        </p>
      </div>
    </div>
  );
}
