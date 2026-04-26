"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { validatePasswordStrength } from "@/lib/auth-validation";
import { hasSupabaseCredentials } from "@/lib/env-public";

export default function UpdatePasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const pwErr = validatePasswordStrength(password);
    if (pwErr) {
      setMessage({ type: "err", text: pwErr });
      return;
    }
    if (password !== confirm) {
      setMessage({ type: "err", text: "הסיסמאות אינן תואמות." });
      return;
    }
    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      setMessage({ type: "err", text: "הגדרות Supabase חסרות." });
      return;
    }
    setPending(true);
    const { error } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (error) {
      setMessage({ type: "err", text: `שגיאה: ${error.message}` });
      return;
    }
    setMessage({ type: "ok", text: "הסיסמה עודכנה בהצלחה! מעביר אותך להתחברות..." });
    window.setTimeout(() => {
      router.push("/login");
      router.refresh();
    }, 2000);
  };

  if (!hasSupabaseCredentials) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-300">
        חסרות משתני סביבה ל-Supabase.
      </div>
    );
  }

  return (
    <div className="auth-page" dir="rtl">
      <div className="auth-card">
        <h1 className="text-xl font-semibold text-slate-100">הגדרת סיסמה חדשה</h1>
        <p className="mt-2 text-sm text-slate-500">לאחר איפוס מהמייל, בחרו סיסמה חזקה חדשה.</p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-400">סיסמה חדשה</span>
            <div className="relative mt-2">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="auth-input pe-12"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                className="absolute end-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#168db8]/70"
                aria-label={showConfirm ? "הסתר אימות סיסמה" : "הצג אימות סיסמה"}
                aria-pressed={showConfirm}
              >
                {showConfirm ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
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
            {pending ? "שומר..." : "עדכן סיסמה"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-500">
          <Link href="/login" className="text-[#8ec7dc] hover:underline">
            חזרה להתחברות
          </Link>
        </p>
      </div>
    </div>
  );
}
