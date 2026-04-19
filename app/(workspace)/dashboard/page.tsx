"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import type { LucideIcon } from "lucide-react";
import { Calculator, Gauge, Lightbulb, Minus, Target, TrendingDown, Wallet, X } from "lucide-react";
import { hasSupabaseCredentials, supabase } from "@/lib/supabase-client";
import {
  defaultEfficiency,
  EFF_KEYS,
  EFF_LABELS,
  emptyScenario,
  hasMeaningfulDashboardInputs,
  type EffKey,
  type ScenarioStrings,
} from "@/lib/dashboard-state";
import { parseNonNegativeFloat } from "@/lib/numeric-input";

/** Legacy Supabase columns (formerly firm profile); no global office state — zeros unless noted. */
const SAVED_QUOTE_OFFICE_SNAPSHOT = {
  monthly_gross_salary: 0,
  monthly_overhead: 0,
  hours_per_month: 0,
  profit_multiplier: 0,
  portfolio_exempt_qty: 0,
  portfolio_independent_qty: 0,
  portfolio_companies_qty: 0,
  portfolio_independent_report_qty: 0,
  portfolio_salaries_qty: 0,
} as const;

/** Trim trailing zeros; integers display without decimals (e.g. 5 not 5.00). */
function formatCleanNumeric(value: number): string {
  const n = Number(value.toFixed(2));
  if (!Number.isFinite(n)) return "0";
  return Number.isInteger(n) ? String(n) : String(n);
}

function formatMoney(value: number): string {
  const n = Number(Math.abs(value).toFixed(2));
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n);
  return value < 0 ? `-₪${formatted}` : `₪${formatted}`;
}

type ScenarioNumbers = {
  operatingHours: number;
  volumeHoursFromMatching: number;
  totalHours: number;
  avgMonthlyTx: number;
  employerHr: number;
  multPct: number;
  directCost: number;
  grossCost: number;
  priceToClient: number;
  pocket: number;
  profitPctOnGross: number;
};

/**
 * matchingQtyPerHour: Qty/Hr "התאמה" — נוכחי למצב נתון, יעד למצב רצוי.
 * סדר חישוב קבוע (כל הקלטים מפוענחים עם parseNonNegativeFloat):
 * 1) עלות ישירה = (כמות תנועות ÷ התאמה) × עלות מעביד
 * 2) עלות ברוטו = (עלות מעביד × שעות תפעול) + עלות ישירה
 * 3) תמחור ללקוח = (עלות ברוטו × מכפיל %) ÷ 100
 * 4) נשאר לי בכיס = תמחור ללקוח − עלות ברוטו
 * 5) רווח באחוזים = (נשאר לי בכיס ÷ עלות ברוטו) × 100
 */
function computeScenario(s: ScenarioStrings, matchingQtyPerHour: string): ScenarioNumbers {
  const operatingHours = parseNonNegativeFloat(s.netOpsHours);
  const avgMonthlyTx = parseNonNegativeFloat(s.avgMonthlyTx);
  const matchPerHr = parseNonNegativeFloat(matchingQtyPerHour);
  const employerHr = parseNonNegativeFloat(s.employerHourly);
  const multPct = parseNonNegativeFloat(s.pricingMultiplierPct);

  const volumeHoursFromMatching = matchPerHr > 0 ? avgMonthlyTx / matchPerHr : 0;
  const totalHours = operatingHours + volumeHoursFromMatching;

  // 1. Direct cost
  const directCost = matchPerHr > 0 ? (avgMonthlyTx / matchPerHr) * employerHr : 0;
  // 2. Gross cost
  const grossCost = employerHr * operatingHours + directCost;
  // 3. Client pricing
  const priceToClient = (grossCost * multPct) / 100;
  // 4. Net profit ("נשאר לי בכיס")
  const pocket = priceToClient - grossCost;
  // 5. Profit %
  const profitPctOnGross = grossCost > 0 ? (pocket / grossCost) * 100 : 0;

  return {
    operatingHours,
    volumeHoursFromMatching,
    totalHours,
    avgMonthlyTx,
    employerHr,
    multPct,
    directCost,
    grossCost,
    priceToClient,
    pocket,
    profitPctOnGross,
  };
}

/** Max |(יעד÷נוכחי)×100 − 100| across efficiency rows — above this = "significant" gap */
const EFFICIENCY_GAP_SIGNIFICANT_PCT = 22;
/** Relative closeness of current vs desired on core outputs (share of scale) */
const STATE_NEAR_REL_EPS = 0.06;

function buildManagementInsights(
  current: ScenarioNumbers,
  optimal: ScenarioNumbers,
  efficiency: Record<EffKey, { current: string; target: string }>,
): string[] {
  const out: string[] = [];

  const scale = Math.max(
    1,
    Math.abs(current.grossCost),
    Math.abs(optimal.grossCost),
    Math.abs(current.priceToClient),
    Math.abs(optimal.priceToClient),
  );
  const grossClose =
    optimal.grossCost > 0 &&
    current.grossCost > 0 &&
    Math.abs(current.grossCost / optimal.grossCost - 1) <= STATE_NEAR_REL_EPS;
  const priceClose =
    optimal.priceToClient > 0 &&
    current.priceToClient > 0 &&
    Math.abs(current.priceToClient / optimal.priceToClient - 1) <= STATE_NEAR_REL_EPS;
  const pocketClose = Math.abs(current.pocket - optimal.pocket) <= scale * 0.08;

  if (grossClose && priceClose && pocketClose) {
    out.push(
      "התיק מנוהל ביעילות גבוהה הקרובה למצב האופטימלי. מומלץ לשמר את מתכונת העבודה הקיימת.",
    );
    return out;
  }

  const thinMargin =
    current.grossCost > 0 &&
    (current.pocket < 0 ||
      current.profitPctOnGross < 9 ||
      current.priceToClient / current.grossCost < 1.1);
  if (thinMargin) {
    out.push(
      "עלות העבודה בתיק גבוהה ביחס לתמחור הנוכחי. מומלץ לבחון העלאת שכר טרחה או צמצום זמן בטלה.",
    );
  }

  let maxEffDeviation = 0;
  for (const key of EFF_KEYS) {
    const c = parseNonNegativeFloat(efficiency[key].current);
    const t = parseNonNegativeFloat(efficiency[key].target);
    if (c > 0 && t > 0) {
      maxEffDeviation = Math.max(maxEffDeviation, Math.abs((t / c) * 100 - 100));
    }
  }
  if (maxEffDeviation >= EFFICIENCY_GAP_SIGNIFICANT_PCT) {
    out.push(
      "קיים פער משמעותי ביעילות הביצוע. שיפור תהליכי העבודה (התאמות וסיווגים) יחסוך שעות עבודה יקרות ויגדיל ישירות את הרווח.",
    );
  }

  if (out.length === 0) {
    out.push(
      "השוו את מדדי העלות והתמחור בין המצבים כדי לזהות הזדמנויות לשיפור רווחיות.",
    );
  }

  return out.slice(0, 2);
}

function GettingStartedTip({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div className="mb-6 rounded-2xl border border-indigo-500/25 bg-indigo-500/5 p-5 ring-1 ring-indigo-500/20">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300/90">התחלה מהירה</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            <span className="font-medium text-slate-200">מצב נתון</span> משקף את הביצועים וההתאמות (Qty/Hr) כפי
            שקורים היום. <span className="font-medium text-slate-200">מצב רצוי</span> משתמש ב-Qty/Hr יעד בכרטיס
            יעילות — כך ניתן להשוות עלות, תמחור ורווח בין המצבים ולזהות פערים לפני קבלת החלטות מחיר.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded-lg border border-slate-600 p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
          aria-label="סגור"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function ManagementInsightsBlock({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <div className="mt-6 rounded-2xl border border-slate-600/40 bg-slate-900/50 p-5 ring-1 ring-slate-700/40">
      <div className="flex items-center gap-2 border-b border-slate-700/80 pb-3">
        <Lightbulb className="h-5 w-5 text-slate-400" />
        <h2 className="text-base font-semibold text-slate-100">תובנות ניהוליות</h2>
      </div>
      <ul className="mt-4 list-none space-y-3 text-sm leading-relaxed text-slate-300">
        {lines.map((line, i) => (
          <li key={i} className="border-r-2 border-slate-600/60 pr-3">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

const SCENARIO_INPUT_CLASS =
  "mt-3 w-full rounded-xl border border-amber-500/25 bg-amber-950/20 px-4 py-2.5 text-sm text-slate-100 outline-none ring-amber-500/30 placeholder:text-slate-600 focus:ring-2";

/** יחס פער: עלויות — נמוך יותר במצב נתון טוב; תמחור — גבוה יותר במצב רצוי טוב */
type GapRatioKind = "cost" | "revenue";

const GAP_CARD_CLASS =
  "rounded-xl border border-slate-600/50 bg-slate-950/40 px-3 py-2.5 ring-1 ring-slate-700/30";

function GapValue({
  label,
  current,
  optimal,
  money,
  gapRatio,
}: {
  label: string;
  current: number;
  optimal: number;
  money?: boolean;
  /** Gap: (נוכחי ÷ רצוי) × 100 — 100% = שוויון */
  gapRatio?: GapRatioKind;
}) {
  if (gapRatio) {
    const pct =
      optimal > 0 && Number.isFinite(current / optimal) ? (current / optimal) * 100 : null;
    return (
      <div className={GAP_CARD_CLASS}>
        <p className="text-[11px] text-slate-500">{label}</p>
        <p className="mt-1 text-sm font-semibold tabular-nums text-slate-200">
          {pct === null ? "—" : `${pct.toFixed(1)}%`}
        </p>
      </div>
    );
  }

  const delta = optimal - current;
  const fmt = money ? formatMoney : (n: number) => formatCleanNumeric(n);
  return (
    <div className={GAP_CARD_CLASS}>
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold tabular-nums text-slate-200">
        {delta === 0 ? (
          "—"
        ) : (
          <>
            {delta > 0 ? "+" : ""}
            {fmt(delta)}
          </>
        )}
      </p>
    </div>
  );
}

function ScenarioForm({
  title,
  str,
  onFieldChange,
}: {
  title: string;
  str: ScenarioStrings;
  onFieldChange: (field: keyof ScenarioStrings, raw: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-amber-500/20 bg-amber-950/10 p-5">
      <h3 className="text-sm font-semibold text-amber-100">{title}</h3>
      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium text-amber-200/90">שעות תפעול לקוח (נטו)</span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={str.netOpsHours}
            onChange={(e) => onFieldChange("netOpsHours", e.target.value)}
            className={SCENARIO_INPUT_CLASS}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium text-amber-200/90">כמות תנועות ממוצע חודשי</span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={str.avgMonthlyTx}
            onChange={(e) => onFieldChange("avgMonthlyTx", e.target.value)}
            className={SCENARIO_INPUT_CLASS}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium text-amber-200/90">עלות מעביד (לשעה)</span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={str.employerHourly}
            onChange={(e) => onFieldChange("employerHourly", e.target.value)}
            className={SCENARIO_INPUT_CLASS}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium text-amber-200/90">תמחור לפי מכפלה באחוזים (%)</span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={str.pricingMultiplierPct}
            onChange={(e) => onFieldChange("pricingMultiplierPct", e.target.value)}
            className={SCENARIO_INPUT_CLASS}
          />
        </label>
      </div>
    </div>
  );
}

function OutColumn({
  title,
  icon: Icon,
  tone,
  s,
}: {
  title: string;
  icon: LucideIcon;
  tone: "slate" | "indigo";
  s: ScenarioNumbers;
}) {
  return (
    <div
      className={`rounded-2xl border p-5 ${
        tone === "indigo"
          ? "border-indigo-500/35 bg-indigo-500/10"
          : "border-slate-700 bg-slate-900/55"
      }`}
    >
      <div className="flex items-center gap-2 border-b border-slate-700/80 pb-3">
        <Icon className={`h-5 w-5 ${tone === "indigo" ? "text-indigo-300" : "text-slate-400"}`} />
        <h2 className="text-lg font-semibold text-slate-100">{title}</h2>
      </div>
      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex justify-between gap-2 border-b border-slate-800/80 pb-2">
          <dt className="text-slate-400">שעות נפח</dt>
          <dd className="font-semibold tabular-nums text-slate-300">
            {formatCleanNumeric(s.volumeHoursFromMatching)}
          </dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-800/80 pb-2">
          <dt className="text-slate-400">סה״כ שעות</dt>
          <dd className="font-semibold tabular-nums text-slate-300">{formatCleanNumeric(s.totalHours)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-800/80 pb-2">
          <dt className="text-slate-400">עלות ישירה</dt>
          <dd className="font-semibold tabular-nums text-slate-100">{formatMoney(s.directCost)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-800/80 pb-2">
          <dt className="text-slate-400">עלות ברוטו</dt>
          <dd className="font-semibold tabular-nums text-slate-100">{formatMoney(s.grossCost)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-800/80 pb-2">
          <dt className="text-slate-400">תמחור ללקוח</dt>
          <dd className="font-semibold tabular-nums text-slate-100">{formatMoney(s.priceToClient)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-800/80 pb-2">
          <dt className="text-slate-400">נשאר לי בכיס</dt>
          <dd className="font-semibold tabular-nums text-slate-100">{formatMoney(s.pocket)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-400">רווח באחוזים</dt>
          <dd className="font-semibold tabular-nums text-slate-200">
            {formatCleanNumeric(s.profitPctOnGross)}%
          </dd>
        </div>
      </dl>
    </div>
  );
}

const EFFICIENCY_INPUT_CLASS =
  "mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100";

function EfficiencyPanel({
  efficiency,
  onCurrentChange,
  onTargetChange,
}: {
  efficiency: Record<EffKey, { current: string; target: string }>;
  onCurrentChange: (key: EffKey, raw: string) => void;
  onTargetChange: (key: EffKey, raw: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="flex items-center gap-2">
        <Calculator className="h-5 w-5 text-indigo-400" />
        <h3 className="text-base font-semibold text-slate-100">יעילות פעילות</h3>
      </div>
      <div className="mt-5 space-y-5">
        {EFF_KEYS.map((key) => {
          const row = efficiency[key];
          return (
            <div key={key} className="rounded-xl border border-slate-700 bg-slate-950/50 p-4">
              <p className="text-sm font-medium text-slate-200">{EFF_LABELS[key]}</p>
              <div className="mt-3 grid grid-cols-2 gap-4">
                <label className="text-[11px] font-medium text-slate-400">
                  Qty/Hr נוכחי
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={row.current}
                    onChange={(e) => onCurrentChange(key, e.target.value)}
                    className={EFFICIENCY_INPUT_CLASS}
                  />
                </label>
                <label className="text-[11px] font-medium text-slate-400">
                  Qty/Hr יעד
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={row.target}
                    onChange={(e) => onTargetChange(key, e.target.value)}
                    className={EFFICIENCY_INPUT_CLASS}
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [sessionUser, setSessionUser] = useState<User | null>(null);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [showWelcomeTip, setShowWelcomeTip] = useState(false);

  const [currentStr, setCurrentStr] = useState<ScenarioStrings>(emptyScenario);
  const [optimalStr, setOptimalStr] = useState<ScenarioStrings>(emptyScenario);
  const [efficiency, setEfficiency] =
    useState<Record<EffKey, { current: string; target: string }>>(defaultEfficiency);

  const [clientName, setClientName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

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
    if (!supabase || !sessionUser) {
      setWorkspaceReady(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("dashboard_workspace")
        .select("*")
        .eq("user_id", sessionUser.id)
        .maybeSingle();
      if (cancelled) return;
      if (error) {
        console.error(error);
        setWorkspaceReady(true);
        return;
      }
      if (data) {
        const cur = data.current_scenario as ScenarioStrings | null;
        const opt = data.optimal_scenario as ScenarioStrings | null;
        const eff = data.efficiency as Record<EffKey, { current: string; target: string }> | null;
        setClientName(typeof data.client_name === "string" ? data.client_name : "");
        setCurrentStr(cur ? { ...emptyScenario(), ...cur } : emptyScenario());
        setOptimalStr(opt ? { ...emptyScenario(), ...opt } : emptyScenario());
        setEfficiency(eff ? { ...defaultEfficiency(), ...eff } : defaultEfficiency());
        const seen = data.getting_started_seen === true;
        setShowWelcomeTip(!seen);
      } else {
        setShowWelcomeTip(true);
      }
      setWorkspaceReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUser]);

  const dismissWelcome = useCallback(() => {
    setShowWelcomeTip(false);
  }, []);

  useEffect(() => {
    if (!supabase || !sessionUser || !workspaceReady) return;
    const client = supabase;
    const t = window.setTimeout(() => {
      void client.from("dashboard_workspace").upsert(
        {
          user_id: sessionUser.id,
          client_name: clientName,
          current_scenario: currentStr,
          optimal_scenario: optimalStr,
          efficiency,
          getting_started_seen: !showWelcomeTip,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );
    }, 750);
    return () => window.clearTimeout(t);
  }, [sessionUser, workspaceReady, clientName, currentStr, optimalStr, efficiency, showWelcomeTip]);

  useEffect(() => {
    if (saveNotice?.type !== "success") return;
    const timer = window.setTimeout(() => setSaveNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [saveNotice]);

  const current = useMemo(
    () => computeScenario(currentStr, efficiency.matching.current),
    [currentStr, efficiency.matching.current],
  );
  const optimal = useMemo(
    () => computeScenario(optimalStr, efficiency.matching.target),
    [optimalStr, efficiency.matching.target],
  );

  const managementInsights = useMemo(
    () => buildManagementInsights(current, optimal, efficiency),
    [current, optimal, efficiency],
  );

  const showInsights = hasMeaningfulDashboardInputs(currentStr, optimalStr, efficiency, clientName);

  const onCurrentScenarioField = useCallback((field: keyof ScenarioStrings, raw: string) => {
    setCurrentStr((prev) => ({ ...prev, [field]: raw }));
  }, []);

  const onOptimalScenarioField = useCallback((field: keyof ScenarioStrings, raw: string) => {
    setOptimalStr((prev) => ({ ...prev, [field]: raw }));
  }, []);

  const onEfficiencyCurrent = useCallback((key: EffKey, raw: string) => {
    setEfficiency((prev) => ({
      ...prev,
      [key]: { ...prev[key], current: raw },
    }));
  }, []);

  const onEfficiencyTarget = useCallback((key: EffKey, raw: string) => {
    setEfficiency((prev) => ({
      ...prev,
      [key]: { ...prev[key], target: raw },
    }));
  }, []);

  const handleSaveQuote = async () => {
    const trimmed = clientName.trim();
    if (!trimmed) {
      setSaveNotice({ type: "error", message: "יש להזין שם לקוח לפני השמירה." });
      return;
    }
    if (!supabase) {
      setSaveNotice({
        type: "error",
        message:
          "חסרים פרטי התחברות ל-Supabase. יש להגדיר NEXT_PUBLIC_SUPABASE_URL ו-NEXT_PUBLIC_SUPABASE_ANON_KEY.",
      });
      return;
    }
    const { data: authData, error: authErr } = await supabase.auth.getUser();
    if (authErr || !authData.user) {
      setSaveNotice({ type: "error", message: "יש להתחבר כדי לשמור הצעה." });
      return;
    }
    setIsSaving(true);
    setSaveNotice(null);
    const { error } = await supabase.from("quotes").insert({
      user_id: authData.user.id,
      client_name: trimmed,
      ...SAVED_QUOTE_OFFICE_SNAPSHOT,
      hourly_cost: optimal.employerHr,
      annual_classifications: 0,
      annual_bank_rows: 0,
      annual_credit_card_rows: 0,
      annual_vat_reports: 0,
      annual_pnl_reports: 0,
      portfolio_net_monthly_hours: 0,
      portfolio_gross_monthly_hours: 0,
      portfolio_annual_hours: 0,
      total_time_minutes: optimal.totalHours * 60,
      annual_gross_cost: optimal.grossCost,
      total_hours: optimal.totalHours,
      final_quote: optimal.priceToClient,
    });
    if (error) {
      setSaveNotice({ type: "error", message: `שמירה נכשלה: ${error.message}` });
      setIsSaving(false);
      return;
    }
    setSaveNotice({ type: "success", message: "הצעת המחיר נשמרה בהצלחה!" });
    setIsSaving(false);
  };

  return (
    <div className="relative min-h-[calc(100vh-4rem)] pb-40" dir="rtl">
      <header className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 md:p-8">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-50 md:text-4xl md:leading-tight">
          תמחור חברות
        </h1>
      </header>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_min(100%,20rem)] xl:items-start">
        <div className="space-y-6">
          {showWelcomeTip ? <GettingStartedTip onDismiss={dismissWelcome} /> : null}
          <label className="block max-w-xl rounded-xl border border-slate-800 bg-slate-900/40 p-4">
            <span className="text-sm font-medium text-slate-200">שם לקוח</span>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none ring-indigo-500 focus:ring-2"
            />
          </label>

          <div className="grid gap-7 lg:grid-cols-2">
            <ScenarioForm title="מצב נתון — קלט" str={currentStr} onFieldChange={onCurrentScenarioField} />
            <ScenarioForm title="מצב רצוי — קלט" str={optimalStr} onFieldChange={onOptimalScenarioField} />
          </div>

          <section>
            <h2 className="mb-4 text-base font-semibold text-slate-200">תוצאות — השוואה בשלוש עמודות</h2>
            <div className="grid gap-4 lg:grid-cols-3">
              <OutColumn title="מצב נתון" icon={Gauge} tone="slate" s={current} />
              <OutColumn title="מצב רצוי" icon={Target} tone="indigo" s={optimal} />
              <div className="rounded-2xl border border-slate-600/50 bg-slate-900/40 p-5 ring-1 ring-slate-700/30">
                <div className="flex items-center gap-2 border-b border-slate-700/80 pb-3">
                  <Minus className="h-5 w-5 text-slate-500" />
                  <h2 className="text-lg font-semibold text-slate-100">הבדל (Gap)</h2>
                </div>
                <div className="mt-4 space-y-3">
                  <GapValue
                    label="עלות ישירה"
                    current={current.directCost}
                    optimal={optimal.directCost}
                    gapRatio="cost"
                  />
                  <GapValue
                    label="עלות ברוטו"
                    current={current.grossCost}
                    optimal={optimal.grossCost}
                    gapRatio="cost"
                  />
                  <GapValue
                    label="תמחור ללקוח"
                    current={current.priceToClient}
                    optimal={optimal.priceToClient}
                    gapRatio="revenue"
                  />
                  <GapValue label="נשאר לי בכיס" current={current.pocket} optimal={optimal.pocket} money />
                  <GapValue
                    label="רווח באחוזים"
                    current={current.profitPctOnGross}
                    optimal={optimal.profitPctOnGross}
                    money={false}
                  />
                </div>
              </div>
            </div>
            {showInsights ? <ManagementInsightsBlock lines={managementInsights} /> : null}
          </section>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6">
          <EfficiencyPanel
            efficiency={efficiency}
            onCurrentChange={onEfficiencyCurrent}
            onTargetChange={onEfficiencyTarget}
          />
        </aside>
      </div>

      {saveNotice?.type === "success" ? (
        <div className="fixed bottom-24 left-4 right-4 z-[60] flex justify-center sm:left-auto sm:right-6 sm:justify-end">
          <div className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-4 py-2 text-sm font-medium text-emerald-100 shadow-lg backdrop-blur">
            {saveNotice.message}
          </div>
        </div>
      ) : null}

      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-800 bg-slate-950/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-4 text-sm text-slate-400">
            <span className="flex items-center gap-1.5">
              <Wallet className="h-4 w-4 text-slate-500" />
              פער בכיס:{" "}
              <strong className="text-slate-100">{formatMoney(optimal.pocket - current.pocket)}</strong>
            </span>
            <span className="flex items-center gap-1.5">
              <TrendingDown className="h-4 w-4 text-slate-500" />
              פער תמחור ללקוח:{" "}
              <strong className="text-slate-100">
                {formatMoney(optimal.priceToClient - current.priceToClient)}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            {!hasSupabaseCredentials ? (
              <span className="text-xs text-amber-400">Supabase לא מוגדר</span>
            ) : null}
            <button
              type="button"
              onClick={handleSaveQuote}
              disabled={isSaving || !hasSupabaseCredentials || !sessionUser}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-transparent" />
                  שומר...
                </>
              ) : (
                "שמור הצעה (מצב רצוי)"
              )}
            </button>
          </div>
        </div>
        {saveNotice?.type === "error" ? (
          <p className="mx-auto mt-2 max-w-6xl text-center text-sm text-rose-400">{saveNotice.message}</p>
        ) : null}
      </div>
    </div>
  );
}
