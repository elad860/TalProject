"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { validatePasswordStrength } from "@/lib/auth-validation";
import { hasSupabaseCredentials } from "@/lib/env-public";

type Status = "checking" | "ready" | "invalid";

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);

  const [status, setStatus] = useState<Status>("checking");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setStatus("invalid");
      return;
    }

    let active = true;
    const timeoutId = window.setTimeout(() => {
      if (active) setStatus((prev) => (prev === "checking" ? "invalid" : prev));
    }, 2500);

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || !!session) {
        setStatus("ready");
      }
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (!error && data.session) {
        setStatus("ready");
        return;
      }
      setStatus("invalid");
    });

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      authSub.subscription.unsubscribe();
    };
  }, [supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    if (!supabase) {
      setMessage({ type: "err", text: "הגדרות Supabase חסרות." });
      return;
    }
    if (status !== "ready") {
      setMessage({ type: "err", text: "קישור האיפוס אינו תקין או שפג תוקפו." });
      return;
    }

    const pwErr = validatePasswordStrength(password);
    if (pwErr) {
      setMessage({ type: "err", text: pwErr });
      return;
    }

    if (password !== confirmPassword) {
      setMessage({ type: "err", text: "הסיסמאות אינן תואמות." });
      return;
    }

    setPending(true);
    const { error } = await supabase.auth.updateUser({ password });
    setPending(false);

    if (error) {
      setMessage({ type: "err", text: `עדכון הסיסמה נכשל: ${error.message}` });
      return;
    }

    setMessage(null);
    setToastText("הסיסמה עודכנה! הנך מועבר לדף הכניסה");
    window.setTimeout(() => setToastText(null), 1600);
    window.setTimeout(() => {
      router.push("/login");
      router.refresh();
    }, 1800);
  };

  if (!hasSupabaseCredentials) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-300" dir="rtl">
        חסרות הגדרות Supabase במערכת.
      </div>
    );
  }

  return (
    <div className="auth-page" dir="rtl">
      {toastText ? (
        <div
          className="fixed top-5 z-50 rounded-xl border border-[#168db8]/40 bg-[#0f2f3c]/90 px-4 py-2 text-sm font-semibold text-[#d8edf6] shadow-lg"
          role="status"
          aria-live="polite"
        >
          {toastText}
        </div>
      ) : null}
      <div className="auth-card">
        <h1 className="text-xl font-semibold text-slate-100">איפוס סיסמה</h1>
        <p className="mt-2 text-sm text-slate-500">הזינו סיסמה חדשה לחשבון שלכם.</p>

        {status === "checking" ? (
          <p className="mt-6 text-sm text-slate-400">מאמת קישור איפוס...</p>
        ) : status === "invalid" ? (
          <div className="mt-6 space-y-3">
            <p className="text-sm text-rose-400">קישור האיפוס אינו תקין או שפג תוקפו.</p>
            <p className="text-sm text-slate-400">יש לחזור למסך ההתחברות ולבקש קישור חדש.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-400">סיסמה חדשה</span>
              <div className="relative mt-2">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="auth-input pe-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#168db8]/70"
                  aria-label={showPassword ? "הסתר סיסמה חדשה" : "הצג סיסמה חדשה"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-400">אימות סיסמה</span>
              <div className="relative mt-2">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="auth-input pe-12"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#168db8]/70"
                  aria-label={showConfirmPassword ? "הסתר אימות סיסמה" : "הצג אימות סיסמה"}
                  aria-pressed={showConfirmPassword}
                >
                  {showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </label>

            {message ? (
              <p className={message.type === "ok" ? "text-sm font-semibold text-[#8ec7dc]" : "text-sm text-rose-400"}>
                {message.text}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={pending}
              className="auth-primary-btn"
            >
              {pending ? "מעדכן..." : "עדכון סיסמה"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-slate-500">
          <Link href="/login" className="text-[#8ec7dc] hover:underline">
            חזרה להתחברות
          </Link>
        </p>
      </div>
    </div>
  );
}
