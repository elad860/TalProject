"use client";

import { useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, Briefcase, Building2, FileText, UserRound, Users } from "lucide-react";
import { parseNonNegativeFloat, parseNonNegativeInt } from "@/lib/numeric-input";

const NET_MONTHLY_CAPACITY = 155;
const GROSS_FACTOR = 1.5;

const CLIENT_TYPES: { key: RowKey; label: string; icon: LucideIcon }[] = [
  { key: "companies", label: "חברות", icon: Building2 },
  { key: "independents", label: "עצמאים", icon: UserRound },
  { key: "exempt", label: "עוסק פטור", icon: Briefcase },
  { key: "reports", label: "דוחות", icon: FileText },
  { key: "salaries", label: "משכורות", icon: Users },
];

type RowKey = "companies" | "independents" | "exempt" | "reports" | "salaries";

/** String state while typing; avoids stripping "." before the number is complete. */
type RowInputStrings = {
  avgNet: string;
  clients: string;
};

const emptyRowInputs = (): RowInputStrings => ({ avgNet: "", clients: "" });

const defaultRowStrings = (): Record<RowKey, RowInputStrings> => ({
  companies: emptyRowInputs(),
  independents: emptyRowInputs(),
  exempt: emptyRowInputs(),
  reports: emptyRowInputs(),
  salaries: emptyRowInputs(),
});

function UtilizationRing({
  percent,
  overCapacity,
}: {
  percent: number;
  overCapacity: boolean;
}) {
  const size = 140;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const display = Math.min(percent, 100);
  const offset = c - (display / 100) * c;

  const strokeClass = overCapacity
    ? "text-rose-500"
    : percent >= 85
      ? "text-amber-400"
      : "text-emerald-500";

  return (
    <div className="relative mx-auto flex h-[140px] w-[140px] items-center justify-center">
      <svg className="-rotate-90" width={size} height={size} aria-hidden>
        <circle
          className="text-slate-800"
          strokeWidth={stroke}
          stroke="currentColor"
          fill="none"
          r={r}
          cx={size / 2}
          cy={size / 2}
        />
        <circle
          className={`transition-[stroke-dashoffset] duration-500 ${strokeClass}`}
          strokeWidth={stroke}
          stroke="currentColor"
          fill="none"
          strokeLinecap="round"
          r={r}
          cx={size / 2}
          cy={size / 2}
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-semibold tabular-nums text-slate-100">
          {percent.toFixed(0)}%
        </span>
        <span className="text-[10px] text-slate-500">ניצול</span>
      </div>
    </div>
  );
}

export default function EmployeeTargetsPage() {
  const [rowStrings, setRowStrings] = useState<Record<RowKey, RowInputStrings>>(defaultRowStrings);

  const { perCardNet, totalNetHours, totalGrossHours, utilizationPercent, overCapacity } =
    useMemo(() => {
      const perCardNet = CLIENT_TYPES.map(({ key, label }) => {
        const row = rowStrings[key];
        const avg = parseNonNegativeFloat(row.avgNet);
        const qty = parseNonNegativeInt(row.clients);
        const net = qty * avg;
        return { key, label, net };
      });
      const totalNetHours = perCardNet.reduce((a, b) => a + b.net, 0);
      const totalGrossHours = totalNetHours * GROSS_FACTOR;
      const utilizationPercent =
        NET_MONTHLY_CAPACITY > 0 ? (totalNetHours / NET_MONTHLY_CAPACITY) * 100 : 0;
      const overCapacity = totalNetHours > NET_MONTHLY_CAPACITY;
      return { perCardNet, totalNetHours, totalGrossHours, utilizationPercent, overCapacity };
    }, [rowStrings]);

  const setAvgNet = (key: RowKey, raw: string) => {
    setRowStrings((prev) => ({ ...prev, [key]: { ...prev[key], avgNet: raw } }));
  };

  const setClients = (key: RowKey, raw: string) => {
    setRowStrings((prev) => ({ ...prev, [key]: { ...prev[key], clients: raw } }));
  };

  const netByKey = Object.fromEntries(perCardNet.map((p) => [p.key, p.net])) as Record<
    RowKey,
    number
  >;

  return (
    <div className="space-y-8 pb-10" dir="rtl">
      <header className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
          שלב 1
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-100">יעדי עובדים ותפוקה</h1>
      </header>

      <div className="flex flex-col-reverse gap-8 xl:flex-row xl:items-start">
        {/* Cards grid */}
        <div className="min-w-0 flex-1 space-y-6">
          <div className="grid gap-6 sm:grid-cols-2">
            {CLIENT_TYPES.map(({ key, label, icon: Icon }) => {
              const row = rowStrings[key];
              const netHours = netByKey[key];
              const grossHours = netHours * GROSS_FACTOR;
              return (
                <article
                  key={key}
                  className="flex flex-col rounded-2xl border border-slate-800/90 bg-slate-900/50 p-6 shadow-sm transition hover:border-slate-700/90"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-950/80 text-indigo-300">
                        <Icon className="h-5 w-5" strokeWidth={1.75} />
                      </span>
                      <h2 className="text-lg font-semibold text-slate-100">{label}</h2>
                    </div>
                    <div className="flex min-w-0 max-w-[55%] flex-col items-end gap-2 text-end sm:max-w-[60%]">
                      <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-medium tabular-nums text-emerald-300">
                        {netHours.toFixed(1)} שעות נטו
                      </span>
                      <div className="w-full rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-2.5">
                        <p className="text-[11px] font-medium text-indigo-200/95">שעות ברוטו</p>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-indigo-100">
                          {grossHours.toFixed(1)} שעות
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 space-y-6">
                    <label className="block">
                      <span className="mb-3 block text-xs font-medium text-slate-400">
                        זמן עבודה ממוצע (נטו)
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={row.avgNet}
                        onChange={(e) => setAvgNet(key, e.target.value)}
                        className="w-full rounded-xl border border-amber-500/20 bg-amber-950/20 px-4 py-3 text-slate-100 outline-none ring-amber-500/30 transition placeholder:text-slate-600 focus:border-amber-500/40 focus:ring-2"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-3 block text-xs font-medium text-slate-400">
                        כמות לקוחות
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={row.clients}
                        onChange={(e) => setClients(key, e.target.value)}
                        className="w-full rounded-xl border border-amber-500/20 bg-amber-950/20 px-4 py-3 text-slate-100 outline-none ring-amber-500/30 transition placeholder:text-slate-600 focus:border-amber-500/40 focus:ring-2"
                      />
                    </label>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Sticky summary */}
        <aside className="flex shrink-0 flex-col gap-4 xl:w-[min(100%,20rem)] xl:sticky xl:top-6">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-lg">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-500">
              סיכום משרד
            </p>
            <h3 className="mt-1 text-base font-semibold text-slate-100">קיבולת וניצול</h3>

            <div className="mt-2">
              <UtilizationRing
                percent={utilizationPercent}
                overCapacity={overCapacity}
              />
            </div>

            {overCapacity ? (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>חריגה ממכסת שעות עובד</span>
              </div>
            ) : null}

            <dl className="mt-6 space-y-4 border-t border-slate-800 pt-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">סה"כ שעות נטו</dt>
                <dd className="font-semibold tabular-nums text-slate-100">
                  {totalNetHours.toFixed(1)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">סה"כ שעות ברוטו</dt>
                <dd className="font-semibold tabular-nums text-indigo-200">
                  {totalGrossHours.toFixed(1)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <dt>מכסת יעד (נטו)</dt>
                <dd className="tabular-nums">{NET_MONTHLY_CAPACITY} שעות</dd>
              </div>
            </dl>

            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  overCapacity ? "bg-rose-500" : utilizationPercent >= 85 ? "bg-amber-500" : "bg-emerald-500"
                }`}
                style={{
                  width: `${Math.min(100, utilizationPercent)}%`,
                }}
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
