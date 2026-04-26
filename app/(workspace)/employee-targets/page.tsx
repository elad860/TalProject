"use client";

import { useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, Briefcase, Building2, FileText, UserRound, Users } from "lucide-react";
import { grossHoursAfterTimeWaste } from "@/lib/calculator-display";
import { parseNonNegativeFloat, parseNonNegativeInt } from "@/lib/numeric-input";
import { supabase } from "@/lib/supabase-client";
import {
  emptyWorkspaceSessionDraft,
  readWorkspaceSessionDraft,
  writeWorkspaceSessionDraft,
  type WorkspaceSessionDraft,
} from "@/lib/workspace-session";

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

const FIELD_LABEL_CLASS = "mb-3 block text-xs font-medium text-slate-600";
const FIELD_INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-[#161b46] outline-none ring-[#168db8]/25 transition placeholder:text-slate-400 focus:border-[#168db8] focus:ring-2";
const SUMMARY_INPUT_CLASS =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#161b46] outline-none ring-[#168db8]/25 transition focus:border-[#168db8] focus:ring-2";

type EmployeeTargetsSettings = {
  rowStrings: Record<RowKey, RowInputStrings>;
  officeMonthlyStr: string;
  timeWasteStr: string;
};

function parseEmployeeTargetsSettings(raw: unknown): EmployeeTargetsSettings | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const et = obj.employee_targets;
  if (!et || typeof et !== "object") return null;
  const p = et as Record<string, unknown>;
  const rowStringsRaw =
    p.rowStrings && typeof p.rowStrings === "object"
      ? (p.rowStrings as Partial<Record<RowKey, Partial<RowInputStrings>>>)
      : {};
  const rowStrings: Record<RowKey, RowInputStrings> = {
    companies: {
      avgNet: typeof rowStringsRaw.companies?.avgNet === "string" ? rowStringsRaw.companies.avgNet : "",
      clients: typeof rowStringsRaw.companies?.clients === "string" ? rowStringsRaw.companies.clients : "",
    },
    independents: {
      avgNet:
        typeof rowStringsRaw.independents?.avgNet === "string" ? rowStringsRaw.independents.avgNet : "",
      clients:
        typeof rowStringsRaw.independents?.clients === "string" ? rowStringsRaw.independents.clients : "",
    },
    exempt: {
      avgNet: typeof rowStringsRaw.exempt?.avgNet === "string" ? rowStringsRaw.exempt.avgNet : "",
      clients: typeof rowStringsRaw.exempt?.clients === "string" ? rowStringsRaw.exempt.clients : "",
    },
    reports: {
      avgNet: typeof rowStringsRaw.reports?.avgNet === "string" ? rowStringsRaw.reports.avgNet : "",
      clients: typeof rowStringsRaw.reports?.clients === "string" ? rowStringsRaw.reports.clients : "",
    },
    salaries: {
      avgNet: typeof rowStringsRaw.salaries?.avgNet === "string" ? rowStringsRaw.salaries.avgNet : "",
      clients: typeof rowStringsRaw.salaries?.clients === "string" ? rowStringsRaw.salaries.clients : "",
    },
  };
  return {
    rowStrings,
    officeMonthlyStr: typeof p.officeMonthlyStr === "string" ? p.officeMonthlyStr : "",
    timeWasteStr: typeof p.timeWasteStr === "string" ? p.timeWasteStr : "",
  };
}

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
      : "text-[#168db8]";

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
        <span className="text-2xl font-semibold tabular-nums text-[#161b46]">
          {percent.toFixed(0)}%
        </span>
        <span className="text-[10px] text-slate-500">ניצול</span>
      </div>
    </div>
  );
}

export default function EmployeeTargetsPage() {
  const [sessionDraftAtBoot] = useState<WorkspaceSessionDraft | null>(() => readWorkspaceSessionDraft());
  const [rowStrings, setRowStrings] = useState<Record<RowKey, RowInputStrings>>(
    () => sessionDraftAtBoot?.employeeTargets.rowStrings ?? defaultRowStrings(),
  );
  const [officeMonthlyStr, setOfficeMonthlyStr] = useState(
    () => sessionDraftAtBoot?.employeeTargets.officeMonthlyStr ?? "",
  );
  const [timeWasteStr, setTimeWasteStr] = useState(
    () => sessionDraftAtBoot?.employeeTargets.timeWasteStr ?? "",
  );
  const [sessionUser, setSessionUser] = useState<User | null>(null);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getUser().then(({ data: { user } }) => setSessionUser(user));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSessionUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const hasSessionEmployeeDraft =
      sessionDraftAtBoot !== null &&
      Object.values(sessionDraftAtBoot.employeeTargets.rowStrings).some(
        (row) => row.avgNet.trim() !== "" || row.clients.trim() !== "",
      );
    if (hasSessionEmployeeDraft) return;
    if (!supabase || !sessionUser) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from("dashboard_workspace")
          .select("*")
          .eq("user_id", sessionUser.id)
          .maybeSingle();
        if (cancelled) return;
        if (error) {
          console.error(error);
          return;
        }
        if (data == null) return;
        const employeeSettings = parseEmployeeTargetsSettings(data.settings);
        if (employeeSettings) {
          setRowStrings(employeeSettings.rowStrings);
          setOfficeMonthlyStr(employeeSettings.officeMonthlyStr);
          setTimeWasteStr(employeeSettings.timeWasteStr);
          writeWorkspaceSessionDraft({
            ...(sessionDraftAtBoot ?? emptyWorkspaceSessionDraft()),
            employeeTargets: employeeSettings,
            dashboard:
              sessionDraftAtBoot?.dashboard ?? emptyWorkspaceSessionDraft().dashboard,
          });
        }
      } catch (err) {
        console.error(err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUser, sessionDraftAtBoot]);

  useEffect(() => {
    const draft = readWorkspaceSessionDraft() ?? emptyWorkspaceSessionDraft();
    const t = window.setTimeout(() => {
      const employeeTargets: EmployeeTargetsSettings = {
        rowStrings,
        officeMonthlyStr,
        timeWasteStr,
      };
      writeWorkspaceSessionDraft({
        ...draft,
        employeeTargets,
      });
    }, 250);
    return () => window.clearTimeout(t);
  }, [
    rowStrings,
    officeMonthlyStr,
    timeWasteStr,
  ]);

  const officeMonthlyCapacity = useMemo(() => {
    const n = parseNonNegativeFloat(officeMonthlyStr);
    return n > 0 ? n : 0;
  }, [officeMonthlyStr]);

  const timeWastePct = useMemo(() => {
    const w = parseNonNegativeFloat(timeWasteStr);
    if (w <= 0 || w >= 100) return 0;
    return w;
  }, [timeWasteStr]);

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
      const totalGrossHours = grossHoursAfterTimeWaste(totalNetHours, timeWastePct);
      const utilizationPercent =
        officeMonthlyCapacity > 0 ? (totalNetHours / officeMonthlyCapacity) * 100 : 0;
      const overCapacity =
        officeMonthlyCapacity > 0 && totalNetHours > officeMonthlyCapacity;
      return { perCardNet, totalNetHours, totalGrossHours, utilizationPercent, overCapacity };
    }, [rowStrings, officeMonthlyCapacity, timeWastePct]);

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
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold text-[#161b46]">יעדי עובדים ותפוקה</h1>
          <img src="/logo.png" alt="Tal Kidishman" className="h-14 w-auto rounded-md object-contain" />
        </div>
      </header>

      <div className="flex flex-col-reverse gap-8 xl:flex-row xl:items-start">
        {/* Cards grid */}
        <div className="min-w-0 flex-1 space-y-6">
          <div className="grid gap-6 sm:grid-cols-2">
            {CLIENT_TYPES.map(({ key, label, icon: Icon }) => {
              const row = rowStrings[key];
              const netHours = netByKey[key];
              const grossHours = grossHoursAfterTimeWaste(netHours, timeWastePct);
              const shareOfOffice =
                officeMonthlyCapacity > 0 ? (netHours / officeMonthlyCapacity) * 100 : 0;
              return (
                <article
                  key={key}
                  className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-[#168db8]/30"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#168db8]">
                        <Icon className="h-5 w-5" strokeWidth={1.75} />
                      </span>
                      <h2 className="text-lg font-semibold text-[#161b46]">{label}</h2>
                    </div>
                    <div className="flex min-w-0 max-w-[55%] flex-col items-end gap-2 text-end sm:max-w-[60%]">
                      <span className="rounded-full border border-[#168db8]/35 bg-[#168db8]/10 px-3 py-1 text-xs font-semibold tabular-nums text-[#161b46]">
                        {netHours.toFixed(1)} נטו (עבודה)
                      </span>
                      <div className="w-full rounded-xl border border-[#168db8]/35 bg-[#168db8]/10 px-3 py-2.5">
                        <p className="text-[11px] font-semibold text-[#161b46]">
                          ברוטו — לחיוב (כולל ביטול זמן)
                        </p>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#161b46]">
                          {grossHours.toFixed(1)} שעות
                        </p>
                      </div>
                      {netHours > 0 && officeMonthlyCapacity > 0 ? (
                        <div className="w-full text-end">
                          <p className="text-[11px] text-slate-500">חלק ממשרה</p>
                          <p className="text-xs font-semibold tabular-nums text-[#161b46]">
                            {shareOfOffice.toFixed(1)}% מתוך {officeMonthlyCapacity.toFixed(0)} שעות משרה חודשיות
                            - יעד
                          </p>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-amber-500/80 transition-all"
                              style={{ width: `${Math.min(100, shareOfOffice)}%` }}
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-5 space-y-6">
                    <label className="block">
                      <span className={FIELD_LABEL_CLASS}>
                        זמן עבודה ממוצע בחודש פר תיק לשעה
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={row.avgNet}
                        onChange={(e) => setAvgNet(key, e.target.value)}
                        className={FIELD_INPUT_CLASS}
                      />
                    </label>
                    <label className="block">
                      <span className={FIELD_LABEL_CLASS}>
                        כמות לקוחות
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={row.clients}
                        onChange={(e) => setClients(key, e.target.value)}
                        className={FIELD_INPUT_CLASS}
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
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-300">
              סיכום משרד
            </p>
            <h3 className="mt-1 text-base font-semibold text-[#161b46]">קיבולת וניצול</h3>

            <div className="mt-4 space-y-3 border-b border-slate-200 pb-4">
              <label className="block text-[11px] font-medium text-slate-600">
                שעות משרה חודשיות - יעד (קיבולת משרה)
                <input
                  type="text"
                  inputMode="decimal"
                  value={officeMonthlyStr}
                  onChange={(e) => setOfficeMonthlyStr(e.target.value)}
                  className={SUMMARY_INPUT_CLASS}
                />
              </label>
              <label className="block text-[11px] font-medium text-slate-600">
                אחוז ביטול זמן (%) — מעדכן את סה״כ שעות ברוטו (כולל ביטול זמן)
                <input
                  type="text"
                  inputMode="decimal"
                  value={timeWasteStr}
                  onChange={(e) => setTimeWasteStr(e.target.value)}
                  className={SUMMARY_INPUT_CLASS}
                />
              </label>
            </div>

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

            <dl className="mt-6 space-y-4 border-t border-slate-200 pt-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="max-w-[65%] text-[#161b46]">
                  סה״כ שעות נטו
                  <span className="mt-0.5 block text-[10px] text-slate-500">עבודה בפועל</span>
                </dt>
                <dd className="font-semibold tabular-nums text-[#161b46]">
                  {totalNetHours.toFixed(1)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="max-w-[65%] text-[#161b46]">
                  סה״כ שעות ברוטו (כולל ביטול זמן)
                  <span className="mt-0.5 block text-[10px] text-slate-500">לחיוב לקוח</span>
                </dt>
                <dd className="font-semibold tabular-nums text-[#161b46]">
                  {totalGrossHours.toFixed(1)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <dt>שעות משרה חודשיות - יעד (בסיס ניצול)</dt>
                <dd className="tabular-nums">{officeMonthlyCapacity.toFixed(0)} שעות</dd>
              </div>
            </dl>

            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  overCapacity ? "bg-rose-500" : utilizationPercent >= 85 ? "bg-amber-500" : "bg-[#168db8]"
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
