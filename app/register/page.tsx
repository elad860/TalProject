"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  isValidEmail,
  validatePasswordStrength,
  validateRequiredName,
} from "@/lib/auth-validation";
import { getSiteUrl, hasSupabaseCredentials } from "@/lib/env-public";

const INPUT_CLASS =
  "auth-input";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
      <div className="auth-page" dir="rtl">
        <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-6 text-center text-sm text-amber-200">
          יש להגדיר NEXT_PUBLIC_SUPABASE_URL ו-NEXT_PUBLIC_SUPABASE_ANON_KEY
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page" dir="rtl">
      <div className="auth-card">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">הרשמה</h1>
        <p className="mt-2 text-sm text-slate-500">יצירת חשבון חדש למרחב העבודה</p>

        {registered ? (
          <div className="mt-8 space-y-4 rounded-xl border border-[#168db8]/30 bg-[#168db8]/10 p-5 text-sm leading-relaxed text-[#d8edf6]">
            <p className="font-semibold text-white">נרשמתם בהצלחה.</p>
            <p>
              שלחנו קישור לאימות כתובת המייל. יש לבדוק את תיבת הדואר (וגם ספאם) וללחוץ על הקישור כדי להפעיל את
              החשבון. לאחר האימות ניתן{" "}
              <Link href="/login" className="font-semibold text-[#8ec7dc] underline-offset-2 hover:underline">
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
              <div className="relative mt-2">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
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
              <span className="mt-1.5 block text-[11px] text-slate-500">
                לפחות 8 תווים, כולל אות וספרה אחת לפחות
              </span>
            </label>
            {error ? <p className="text-sm text-rose-400">{error}</p> : null}
            <button
              type="submit"
              disabled={pending}
              className="auth-primary-btn"
            >
              {pending ? "נרשמים..." : "הרשמה"}
            </button>
          </form>
        )}

        <p className="mt-8 text-center text-sm text-slate-500">
          כבר רשומים?{" "}
          <Link href="/login" className="font-semibold text-[#8ec7dc] hover:text-[#b2dced]">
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
