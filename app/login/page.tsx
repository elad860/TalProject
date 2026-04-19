"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { getSiteUrl, hasSupabaseCredentials } from "@/lib/env-public";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
      redirectTo: `${origin}/auth/callback?next=/auth/update-password`,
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
            className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none ring-indigo-500 focus:ring-2"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-400">סיסמה</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none ring-indigo-500 focus:ring-2"
          />
        </label>
        {searchParams.get("error") === "auth" ? (
          <p className="text-sm text-rose-400">ההתחברות נכשלה. נסו שוב.</p>
        ) : null}
        {error ? <p className="text-sm text-rose-400">{error}</p> : null}
        {resetSent ? (
          <p className="text-sm text-emerald-400">נשלח מייל לשחזור סיסמה (אם החשבון קיים).</p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-xl bg-indigo-500 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
        >
          {pending ? "מתחבר..." : "התחברות"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        משתמש חדש?{" "}
        <Link href="/register" className="font-medium text-indigo-400 hover:text-indigo-300">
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-12" dir="rtl">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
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
