"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { supabase } from "@/lib/supabase-client";

type NavItem = {
  href: string;
  label: string;
  description: string;
};

const navItems: NavItem[] = [
  {
    href: "/employee-targets",
    label: "יעדי עובדים ותפוקה",
    description: "ניתוח עומס וניצול מול מכסה",
  },
  {
    href: "/dashboard",
    label: "תמחור חברות",
    description: "השוואת מצבים והצעת מחיר",
  },
  { href: "/client-quotes", label: "הצעות שמורות", description: "רשימת הצעות" },
];

export function SidebarNav() {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/login");
    router.refresh();
  };

  return (
    <aside className="flex min-h-screen w-full max-w-72 flex-col border-r border-slate-800/80 bg-slate-900/80 p-5">
      <div className="mb-8 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
          כלי ניתוח
        </p>
        <p className="mt-2 text-lg font-semibold text-slate-100">מרחב עבודה</p>
      </div>

      <nav className="flex flex-col gap-2">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (pathname.startsWith(item.href) && item.href !== "/dashboard");

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group rounded-xl border px-4 py-3 transition ${
                isActive
                  ? "border-indigo-500/50 bg-indigo-500/10"
                  : "border-slate-800 bg-slate-950/40 hover:border-slate-700 hover:bg-slate-900/70"
              }`}
            >
              <p
                className={`text-sm font-semibold ${
                  isActive ? "text-indigo-300" : "text-slate-100"
                }`}
              >
                {item.label}
              </p>
              <p className="text-xs text-slate-400">{item.description}</p>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto border-t border-slate-800 pt-4">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950/50 px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-900 hover:text-slate-100"
        >
          <LogOut className="h-4 w-4" />
          התנתקות
        </button>
      </div>
    </aside>
  );
}
