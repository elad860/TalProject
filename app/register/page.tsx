"use client";

import { useState } from "react";
import Link from "next/link";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  isValidEmail,
  validatePasswordStrength,
  validateRequiredName,
} from "@/lib/auth-validation";
import { getSiteUrl, hasSupabaseCredentials } from "@/lib/env-public";

const INPUT_CLASS =
  "mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none ring-indigo-500 focus:ring-2";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [officeName, setOfficeName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [registered, setRegistered] = useState(false);

  const supabase = createBrowserSupabaseClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!supabase) {
      setError("חסרות הגדרות Supabase.");
      return;
    }

    const em = email.trim();
    if (!isValidEmail(em)) {
      setError("כתובת האימייל אינה תקינה.");
      return;
    }

    const pwErr = validatePasswordStrength(password);
    if (pwErr) {
      setError(pwErr);
      return;
    }

    const nameErr =
      validateRequiredName(fullName, "שם מלא") || validateRequiredName(officeName, "שם המשרד");
    if (nameErr) {
      setError(nameErr);
      return;
    }

    setPending(true);
    const origin = getSiteUrl();
    const { error: signErr } = await supabase.auth.signUp({
      email: em.toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${origin}/auth/callback?next=/login`,
        data: {
          full_name: fullName.trim(),
          office_name: officeName.trim(),
        },
      },
    });
    setPending(false);

    if (signErr) {
      setError(signErr.message);
      return;
    }

    setRegistered(true);
  };

  if (!hasSupabaseCredentials) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-12"
        dir="rtl"
      >
        <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-6 text-center text-sm text-amber-200">
          יש להגדיר NEXT_PUBLIC_SUPABASE_URL ו-NEXT_PUBLIC_SUPABASE_ANON_KEY
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-12" dir="rtl">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">הרשמה</h1>
        <p className="mt-2 text-sm text-slate-500">יצירת חשבון חדש למרחב העבודה</p>

        {registered ? (
          <div className="mt-8 space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-sm leading-relaxed text-emerald-100/95">
            <p className="font-medium text-emerald-50">נרשמתם בהצלחה.</p>
            <p>
              שלחנו קישור לאימות כתובת המייל. יש לבדוק את תיבת הדואר (וגם ספאם) וללחוץ על הקישור כדי להפעיל את
              החשבון. לאחר האימות ניתן{" "}
              <Link href="/login" className="font-semibold text-indigo-300 underline-offset-2 hover:underline">
                להתחבר כאן
              </Link>
              .
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <label className="block">
              <span className="text-xs font-medium text-slate-400">שם מלא</span>
              <input
                type="text"
                name="fullName"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-400">שם המשרד</span>
              <input
                type="text"
                name="organization"
                autoComplete="organization"
                value={officeName}
                onChange={(e) => setOfficeName(e.target.value)}
                required
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-400">אימייל</span>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-400">סיסמה</span>
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                className={INPUT_CLASS}
              />
              <span className="mt-1.5 block text-[11px] text-slate-500">
                לפחות 8 תווים, כולל אות וספרה אחת לפחות
              </span>
            </label>
            {error ? <p className="text-sm text-rose-400">{error}</p> : null}
            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-xl bg-indigo-500 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
            >
              {pending ? "נרשמים..." : "הרשמה"}
            </button>
          </form>
        )}

        <p className="mt-8 text-center text-sm text-slate-500">
          כבר רשומים?{" "}
          <Link href="/login" className="font-medium text-indigo-400 hover:text-indigo-300">
            התחברות
          </Link>
        </p>
        <p className="mt-4 text-center text-xs text-slate-600">
          <Link href="/" className="text-slate-500 hover:text-slate-400">
            חזרה לדף הבית
          </Link>
        </p>
      </div>
    </div>
  );
}
