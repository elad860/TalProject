"use client";

import { useState } from "react";
import Link from "next/link";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { hasSupabaseCredentials } from "@/lib/env-public";

export default function UpdatePasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (password.length < 8) {
      setMessage({ type: "err", text: "הסיסמה חייבת להכיל לפחות 8 תווים." });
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
      setMessage({ type: "err", text: error.message });
      return;
    }
    setMessage({ type: "ok", text: "הסיסמה עודכנה. מעבירים ללוח הבקרה..." });
    window.setTimeout(() => {
      window.location.href = "/dashboard";
    }, 1200);
  };

  if (!hasSupabaseCredentials) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-300">
        חסרות משתני סביבה ל-Supabase.
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-12" dir="rtl">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
        <h1 className="text-xl font-semibold text-slate-100">הגדרת סיסמה חדשה</h1>
        <p className="mt-2 text-sm text-slate-500">לאחר איפוס מהמייל, בחרו סיסמה חזקה חדשה.</p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-400">סיסמה חדשה</span>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none ring-indigo-500 focus:ring-2"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-400">אימות סיסמה</span>
            <input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none ring-indigo-500 focus:ring-2"
            />
          </label>
          {message ? (
            <p className={message.type === "ok" ? "text-sm text-emerald-400" : "text-sm text-rose-400"}>
              {message.text}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-xl bg-indigo-500 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
          >
            {pending ? "שומר..." : "עדכן סיסמה"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-500">
          <Link href="/login" className="text-indigo-400 hover:underline">
            חזרה להתחברות
          </Link>
        </p>
      </div>
    </div>
  );
}
