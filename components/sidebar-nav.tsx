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
    try {
      if (typeof window !== "undefined") {
        window.sessionStorage.clear();
      }
    } catch {
      /* ignore */
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/login");
    router.refresh();
  };

  return (
    <aside className="flex min-h-screen w-full max-w-72 flex-col border-l border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-8 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          כלי ניתוח
        </p>
        <p className="mt-2 text-lg font-semibold text-[#161b46]">מרחב עבודה</p>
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
                  ? "border-[#168db8]/45 bg-[#168db8]/10"
                  : "border-slate-200 bg-white hover:border-[#168db8]/30 hover:bg-slate-50"
              }`}
            >
              <p
                className={`text-sm font-semibold ${
                  isActive ? "text-[#168db8]" : "text-[#161b46]"
                }`}
              >
                {item.label}
              </p>
              <p className="text-xs text-slate-500">{item.description}</p>
            </Link>
          );
        })}
      </nav>
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <img src="/logo.png" alt="Tal Kidishman" className="mx-auto h-14 w-auto object-contain" />
      </div>

      <div className="mt-auto border-t border-slate-200 pt-4">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-[#161b46] transition hover:border-[#168db8]/50 hover:bg-[#168db8]/10"
        >
          <LogOut className="h-4 w-4" />
          התנתקות
        </button>
      </div>
    </aside>
  );
}
