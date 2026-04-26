"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import type { LucideIcon } from "lucide-react";
import { Calculator, Gauge, Lightbulb, Minus, Target, TrendingDown, Wallet, X } from "lucide-react";
import { hasSupabaseCredentials, supabase } from "@/lib/supabase-client";
import { grossHoursAfterTimeWaste } from "@/lib/calculator-display";
import { employerGrossHourlyFromNet } from "@/lib/employer-hourly-from-net";
import { computeScenario, type ScenarioNumbers } from "@/lib/pricing-scenario";
import {
  emptyWorkspaceSessionDraft,
  readWorkspaceSessionDraft,
  writeWorkspaceSessionDraft,
  type WorkspaceSessionDraft,
} from "@/lib/workspace-session";
import {
  defaultCalculatorSettings,
  defaultEfficiency,
  EFF_KEYS,
  EFF_LABELS,
  emptyScenario,
  hasMeaningfulDashboardInputs,
  type CalculatorSettings,
  type EffKey,
  type ScenarioStrings,
} from "@/lib/dashboard-state";
import {
  employerNetHourlyValidation,
  qtyPerHrValidation,
  rawDecimalLooksNegative,
  validationBorderClass,
  type FieldValidationLevel,
} from "@/lib/pricing-field-validation";
import { parseNonNegativeFloat } from "@/lib/numeric-input";
import { buildQuotePdf, makeQuotePdfFileName } from "@/lib/quote-pdf";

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
    <div className="mb-6 rounded-2xl border border-[#168db8]/30 bg-white p-5 shadow-sm ring-1 ring-[#168db8]/10">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#168db8]">התחלה מהירה</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            <span className="font-medium text-[#161b46]">מצב נתון</span> משקף את הביצועים וההתאמות (Qty/Hr) כפי
            שקורים היום. <span className="font-medium text-[#161b46]">מצב רצוי</span> משתמש ב-Qty/Hr יעד בכרטיס
            יעילות — כך ניתן להשוות עלות, תמחור ורווח בין המצבים ולזהות פערים לפני קבלת החלטות מחיר.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded-lg border border-slate-300 p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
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
    <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ring-1 ring-slate-100">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <Lightbulb className="h-5 w-5 text-[#168db8]" />
        <h2 className="text-base font-semibold text-[#161b46]">תובנות ניהוליות</h2>
      </div>
      <ul className="mt-4 list-none space-y-3 text-sm leading-relaxed text-slate-600">
        {lines.map((line, i) => (
          <li key={i} className="border-r-2 border-[#168db8]/50 pr-3">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

const SCENARIO_INPUT_BASE =
  "mt-3 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-[#161b46] outline-none ring-[#168db8]/30 placeholder:text-slate-400 focus:border-[#168db8] focus:ring-2";

/** Alias for טפסים שלא משתמשים בולידציית גבול צבע */
const SCENARIO_INPUT_CLASS = SCENARIO_INPUT_BASE;

const SIDEBAR_SMALL_INPUT_CLASS =
  "mt-2 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-[#161b46] outline-none ring-[#168db8]/30 focus:border-[#168db8] focus:ring-2";

/** יחס פער: עלויות — נמוך יותר במצב נתון טוב; תמחור — גבוה יותר במצב רצוי טוב */
type GapRatioKind = "cost" | "revenue";

const GAP_CARD_CLASS =
  "rounded-xl border border-slate-200 bg-white px-3 py-2.5 ring-1 ring-slate-100";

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
        <p className="mt-1 text-sm font-semibold tabular-nums text-[#161b46]">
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
      <p className="mt-1 text-sm font-semibold tabular-nums text-[#161b46]">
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

function scenarioInputClass(level: FieldValidationLevel): string {
  const extra = validationBorderClass(level);
  return extra ? `${SCENARIO_INPUT_BASE} ${extra}` : SCENARIO_INPUT_BASE;
}

function efficiencyInputClass(level: FieldValidationLevel): string {
  const base =
    "mt-2 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-medium text-[#161b46] outline-none ring-[#168db8]/25 focus:border-[#168db8] focus:ring-2";
  const extra = validationBorderClass(level);
  return extra ? `${base} ${extra}` : base;
}

function ScenarioStateCard({
  title,
  str,
  onFieldChange,
  efficiencyBranch,
  efficiency,
  onEfficiencyCurrent,
  onEfficiencyTarget,
  onResetDesiredFromCurrent,
}: {
  title: string;
  str: ScenarioStrings;
  onFieldChange: (field: keyof ScenarioStrings, raw: string) => void;
  efficiencyBranch: "current" | "target";
  efficiency: Record<EffKey, { current: string; target: string }>;
  onEfficiencyCurrent: (key: EffKey, raw: string) => void;
  onEfficiencyTarget: (key: EffKey, raw: string) => void;
  /** רק בכרטיס מצב רצוי — מעתיק קלט מהמצב הנתון להשוואה */
  onResetDesiredFromCurrent?: () => void;
}) {
  const employerNetParsed = parseNonNegativeFloat(str.employerHourly);
  const employerGrossDisplay = employerGrossHourlyFromNet(employerNetParsed);
  const employerVal = employerNetHourlyValidation(str.employerHourly);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#161b46]">{title}</h3>
        {efficiencyBranch === "target" && onResetDesiredFromCurrent ? (
          <button
            type="button"
            onClick={onResetDesiredFromCurrent}
            className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-[#161b46] transition hover:border-[#168db8] hover:bg-[#168db8]/10"
          >
            אפס למצב קיים
          </button>
        ) : null}
      </div>
      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium text-slate-600">
            שעות תפעול לקוח (לא כולל התאמות וסיווגים)
          </span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={str.netOpsHours}
            onChange={(e) => onFieldChange("netOpsHours", e.target.value)}
            className={scenarioInputClass("ok")}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium text-slate-600">
            כמות תנועות ממוצעת חודשית (יש לבדוק 12 חודשים אחרונה ולבצע ממוצע)
          </span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={str.avgMonthlyTx}
            onChange={(e) => onFieldChange("avgMonthlyTx", e.target.value)}
            className={scenarioInputClass("ok")}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium text-slate-600">עלות עובד לשעה נטו</span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={str.employerHourly}
            title={
              employerVal === "error"
                ? "מספר שלילי אינו חוקי לשדה זה"
                : employerVal === "warn"
                  ? "ערך גבוה במיוחד — ודא שהוזנה עלות נטו לשעה"
                  : undefined
            }
            onChange={(e) => onFieldChange("employerHourly", e.target.value)}
            className={scenarioInputClass(employerVal)}
            aria-invalid={employerVal === "error"}
          />
          {rawDecimalLooksNegative(str.employerHourly) ? (
            <p className="mt-1 text-[11px] text-rose-400">יש להזין ערך חיובי בלבד.</p>
          ) : null}
          <div
            className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums text-[#161b46] shadow-inner"
            aria-live="polite"
            aria-atomic="true"
          >
            <span className="text-[11px] text-slate-500">
              עלות מעביד לשעה — ברוטו (מחושב):{" "}
            </span>
            <span className="font-semibold text-[#161b46]">{formatMoney(employerGrossDisplay)}</span>
          </div>
        </label>
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium text-slate-600">תמחור לפי מכפלה באחוזים</span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={str.pricingMultiplierPct}
            onChange={(e) => onFieldChange("pricingMultiplierPct", e.target.value)}
            className={scenarioInputClass("ok")}
          />
          <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
            כמה אחוזים אני רוצה להרוויח על כל שקל של עלות מעביד?
          </p>
        </label>
      </div>

      {efficiencyBranch === "current" ? (
        <div className="mt-6 rounded-xl border border-[#168db8]/25 bg-[#168db8]/5 p-4 ring-1 ring-[#168db8]/10">
          <div className="mb-3 flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[#168db8]" />
            <h4 className="text-sm font-semibold text-[#161b46]">התאמות</h4>
          </div>
          <div className="space-y-4">
            {EFF_KEYS.map((key) => {
              const row = efficiency[key];
              const value = row.current;
              const qVal = qtyPerHrValidation(value, key);
              return (
                <div key={key} className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-sm font-medium text-[#161b46]">{EFF_LABELS[key]}</p>
                  {key === "matching" ? (
                    <p className="mt-0.5 text-[10px] text-slate-500">כמות התאמות של עובד בשעה</p>
                  ) : key === "classifications" ? (
                    <p className="mt-0.5 text-[10px] text-slate-500">כמות התאמות היום בשעה</p>
                  ) : key === "salaries" ? (
                    <p className="mt-0.5 text-[10px] text-slate-500">כמות משכורות היום בשעה</p>
                  ) : null}
                  <label className="mt-2 block text-[11px] font-medium text-slate-400">
                    Qty/Hr נוכחי
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={value}
                      title={
                        qVal === "warn"
                          ? key === "matching"
                            ? "מעל 100 התאמות לשעה — ודא שהנתון הגיוני"
                            : "ערך גבוה — בדוק את הנתון"
                          : undefined
                      }
                      onChange={(e) => onEfficiencyCurrent(key, e.target.value)}
                      className={efficiencyInputClass(qVal)}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-6 rounded-xl border border-[#168db8]/25 bg-[#168db8]/5 p-4 ring-1 ring-[#168db8]/10">
          <div className="mb-3 flex items-center gap-2">
            <Target className="h-4 w-4 text-[#168db8]" />
            <h4 className="text-sm font-semibold text-[#161b46]">יעדי יעילות</h4>
          </div>
          <p className="mb-3 text-[11px] leading-snug text-slate-500">
            Qty/Hr יעד לכל קטגוריה — להשוואה מול ההתאמות במצב הנתון.
          </p>
          <div className="space-y-4">
            {EFF_KEYS.map((key) => {
              const row = efficiency[key];
              const value = row.target;
              const qVal = qtyPerHrValidation(value, key);
              const desiredSubLabel =
                key === "matching"
                  ? "כמות ממוצעת רצויה בשעה"
                  : key === "classifications"
                    ? "כמות סיווגים ממוצעת רצויה בשעה"
                    : "כמות משכורות ממוצעת רצויה בשעה";
              return (
                <div key={key} className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-sm font-medium text-[#161b46]">{EFF_LABELS[key]}</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">{desiredSubLabel}</p>
                  <label className="mt-2 block text-[11px] font-medium text-slate-400">
                    Qty/Hr יעד
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={value}
                      title={
                        qVal === "warn"
                          ? key === "matching"
                            ? "מעל 100 התאמות לשעה — ודא שהנתון הגיוני"
                            : "ערך גבוה — בדוק את הנתון"
                          : undefined
                      }
                      onChange={(e) => onEfficiencyTarget(key, e.target.value)}
                      className={efficiencyInputClass(qVal)}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function OutColumn({
  title,
  icon: Icon,
  tone,
  s,
  timeWastePct,
}: {
  title: string;
  icon: LucideIcon;
  tone: "slate" | "indigo";
  s: ScenarioNumbers;
  /** Display-only: for gross hours row; core `s.totalHours` unchanged */
  timeWastePct: number;
}) {
  const grossAfterWaste = grossHoursAfterTimeWaste(s.totalHours, timeWastePct);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <Icon className={`h-5 w-5 ${tone === "indigo" ? "text-[#168db8]" : "text-slate-500"}`} />
        <h2 className="text-lg font-semibold text-[#161b46]">{title}</h2>
      </div>
      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <dt className="max-w-[58%] text-slate-600">
            שעות נפח
            <span className="mt-0.5 block text-[10px] leading-tight text-slate-500">מתוך התאמה</span>
          </dt>
          <dd className="font-semibold tabular-nums text-[#161b46]">
            {formatCleanNumeric(s.volumeHoursFromMatching)}
          </dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <dt className="max-w-[58%] text-slate-600">
            סה״כ שעות נטו
            <span className="mt-0.5 block text-[10px] leading-tight text-slate-500">עבודה בפועל</span>
          </dt>
          <dd className="font-semibold tabular-nums text-[#161b46]">{formatCleanNumeric(s.totalHours)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2 pt-1">
          <dt className="max-w-[58%] text-slate-600">
            סה״כ שעות ברוטו (כולל ביטול זמן)
            <span className="mt-0.5 block text-[10px] leading-tight text-slate-500">לחיוב לקוח / תמחור</span>
          </dt>
          <dd className="font-semibold tabular-nums text-[#161b46]">{formatCleanNumeric(grossAfterWaste)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <dt className="text-slate-600">עלות ישירה</dt>
          <dd className="font-semibold tabular-nums text-[#161b46]">{formatMoney(s.directCost)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <dt className="text-slate-600">עלות ברוטו</dt>
          <dd className="font-semibold tabular-nums text-[#161b46]">{formatMoney(s.grossCost)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <dt className="text-slate-600">תמחור ללקוח</dt>
          <dd className="font-semibold tabular-nums text-[#161b46]">{formatMoney(s.priceToClient)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <dt className="text-slate-600">רווח גולמי משוער</dt>
          <dd className="font-semibold tabular-nums text-[#161b46]">{formatMoney(s.pocket)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-600">רווח באחוזים</dt>
          <dd className="font-semibold tabular-nums text-[#161b46]">
            {formatCleanNumeric(s.profitPctOnGross)}%
          </dd>
        </div>
      </dl>
    </div>
  );
}

function CalculatorSettingsPanel({
  settings,
  onChange,
}: {
  settings: CalculatorSettings;
  onChange: (field: keyof CalculatorSettings, raw: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-sm font-semibold text-[#161b46]">מחיר נוכחי ללקוח</h3>
      <div className="mt-4">
        <label className="block">
          <span className="text-xs font-medium text-slate-600">מחיר נוכחי ללקוח</span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={settings.currentPriceToClient}
            onChange={(e) => onChange("currentPriceToClient", e.target.value)}
            className={SCENARIO_INPUT_CLASS}
            placeholder="למשל לפי חוזה קיים"
          />
        </label>
      </div>
    </div>
  );
}

/** סרגל צד: ביטול זמן + סיכום ברוטו מול נטו — עדכון חי לפי אחוז הביטול */
function NetGrossAndWasteSidebar({
  timeWastePctStr,
  onTimeWasteChange,
  grossHoursCurrent,
  grossHoursOptimal,
  wastePctDisplay,
}: {
  timeWastePctStr: string;
  onTimeWasteChange: (raw: string) => void;
  grossHoursCurrent: number;
  grossHoursOptimal: number;
  wastePctDisplay: number;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ring-1 ring-slate-100">
      <h3 className="mt-1 text-base font-semibold text-[#161b46]">מהו אחוז ביטול הזמן?</h3>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
        הכנס את אחוז הזמן שהולך לאיבוד (ביטול זמן) כדי לחשב שעות ברוטו לחיוב
      </p>
      <label className="mt-4 block text-[11px] font-medium text-slate-600">
        אחוז ביטול זמן (%)
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={timeWastePctStr}
          onChange={(e) => onTimeWasteChange(e.target.value)}
          className={SIDEBAR_SMALL_INPUT_CLASS}
        />
      </label>
      <p className="mt-1 text-[10px] text-slate-600">מחושב כעת: {wastePctDisplay.toFixed(0)}%</p>
      <div className="mt-4 rounded-xl border border-[#168db8]/30 bg-[#168db8]/5 p-3">
        <p className="text-[11px] font-semibold text-[#161b46]">
          סה״כ שעות ברוטו (כולל ביטול זמן)
        </p>
        <dl className="mt-2 space-y-2 text-sm">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">מצב נתון</dt>
            <dd className="font-semibold tabular-nums text-slate-100">{formatCleanNumeric(grossHoursCurrent)}</dd>
          </div>
          <div className="flex justify-between gap-2 border-t border-slate-800 pt-2">
            <dt className="text-slate-500">מצב רצוי (מומלץ)</dt>
            <dd className="font-semibold tabular-nums text-[#168db8]">
              {formatCleanNumeric(grossHoursOptimal)}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

function PriceGapHighlight({
  recommendedPrice,
  currentPrice,
  gap,
}: {
  recommendedPrice: number;
  currentPrice: number;
  gap: number;
}) {
  const undercharging = gap > 0;
  const over = gap < 0;
  return (
    <div
      className={`rounded-2xl border-2 p-5 shadow-lg ${
        undercharging
          ? "border-rose-500/70 bg-rose-950/45 ring-1 ring-rose-500/30"
          : over
            ? "border-[#168db8]/55 bg-[#168db8]/10 ring-1 ring-[#168db8]/25"
            : "border-slate-600 bg-slate-900/70 ring-1 ring-slate-700/40"
      }`}
    >
      <p className="text-xs font-bold uppercase tracking-[0.15em] text-slate-400">פער מחיר (מומלץ מול קיים)</p>
      <p className="mt-3 text-center font-mono text-base text-slate-200 sm:text-lg">
        <span className="font-semibold text-slate-50">{formatMoney(recommendedPrice)}</span>
        <span className="mx-1 text-slate-500">−</span>
        <span className="font-semibold text-slate-50">{formatMoney(currentPrice)}</span>
        <span className="mx-2 text-slate-500">=</span>
        <span
          className={`text-xl font-bold tabular-nums sm:text-2xl ${
            undercharging ? "text-rose-300" : over ? "text-[#8ec7dc]" : "text-slate-100"
          }`}
        >
          {gap > 0 ? "+" : ""}
          {formatMoney(gap)}
        </span>
      </p>
      <p className="mt-3 text-center text-sm font-medium text-slate-300">
        {undercharging
          ? "המחיר הנוכחי נמוך מהמומלץ — חשיפה לפגיעה ברווח (תמחור מתחת לעלות מלאה)."
          : over
            ? "המחיר הנוכחי גבוה מהמומלץ במצב רצוי."
            : "אין פער בין המחירים."}
      </p>
    </div>
  );
}

export default function DashboardPage() {
  const [sessionUser, setSessionUser] = useState<User | null>(null);
  const [sessionDraftAtBoot] = useState<WorkspaceSessionDraft | null>(() => readWorkspaceSessionDraft());
  const [showWelcomeTip, setShowWelcomeTip] = useState(
    () => sessionDraftAtBoot?.dashboard.showWelcomeTip ?? false,
  );
  const [showEmployerSemanticsNotice, setShowEmployerSemanticsNotice] = useState(
    () => sessionDraftAtBoot?.dashboard.showEmployerSemanticsNotice ?? false,
  );

  const [currentStr, setCurrentStr] = useState<ScenarioStrings>(
    () => sessionDraftAtBoot?.dashboard.currentStr ?? emptyScenario(),
  );
  const [optimalStr, setOptimalStr] = useState<ScenarioStrings>(
    () => sessionDraftAtBoot?.dashboard.optimalStr ?? emptyScenario(),
  );
  const [efficiency, setEfficiency] = useState<Record<EffKey, { current: string; target: string }>>(
    () => sessionDraftAtBoot?.dashboard.efficiency ?? defaultEfficiency(),
  );

  const [clientName, setClientName] = useState(() => sessionDraftAtBoot?.dashboard.clientName ?? "");
  const [calcSettings, setCalcSettings] = useState<CalculatorSettings>(
    () => sessionDraftAtBoot?.dashboard.calcSettings ?? defaultCalculatorSettings(),
  );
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
    const hasSessionDashboardDraft =
      sessionDraftAtBoot !== null &&
      hasMeaningfulDashboardInputs(
        sessionDraftAtBoot.dashboard.currentStr,
        sessionDraftAtBoot.dashboard.optimalStr,
        sessionDraftAtBoot.dashboard.efficiency,
        sessionDraftAtBoot.dashboard.clientName,
        sessionDraftAtBoot.dashboard.calcSettings,
      );
    // Session-first: if we already have draft in session, avoid remote fetch.
    if (hasSessionDashboardDraft) return;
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

        const cur = data.current_scenario as ScenarioStrings | null;
        const opt = data.optimal_scenario as ScenarioStrings | null;
        const eff = data.efficiency as Record<EffKey, { current: string; target: string }> | null;
        const nextClientName = typeof data.client_name === "string" ? data.client_name : "";
        const nextCurrent = cur ? { ...emptyScenario(), ...cur } : emptyScenario();
        const nextOptimal = opt ? { ...emptyScenario(), ...opt } : emptyScenario();
        const nextEfficiency = eff ? { ...defaultEfficiency(), ...eff } : defaultEfficiency();
        const rawSettings = data.settings as CalculatorSettings | null | undefined;
        const settingsObj =
          rawSettings && typeof rawSettings === "object" ? rawSettings : ({} as CalculatorSettings);
        const missingEmployerSemantics = !("employerHourlySemantics" in settingsObj);
        const nextCalcSettings: CalculatorSettings =
          rawSettings && typeof rawSettings === "object"
            ? {
                ...defaultCalculatorSettings(),
                timeWastePct:
                  typeof rawSettings.timeWastePct === "string" ? rawSettings.timeWastePct : "",
                currentPriceToClient:
                  typeof rawSettings.currentPriceToClient === "string"
                    ? rawSettings.currentPriceToClient
                    : "",
                employerHourlySemantics:
                  rawSettings.employerHourlySemantics === "legacy_data_acknowledged"
                    ? "legacy_data_acknowledged"
                    : rawSettings.employerHourlySemantics === "net"
                      ? "net"
                      : "net",
              }
            : defaultCalculatorSettings();
        const seen = data.getting_started_seen === true;

        setClientName(nextClientName);
        setCurrentStr(nextCurrent);
        setOptimalStr(nextOptimal);
        setEfficiency(nextEfficiency);
        setCalcSettings(nextCalcSettings);
        setShowEmployerSemanticsNotice(Boolean(missingEmployerSemantics));
        setShowWelcomeTip(!seen);

        writeWorkspaceSessionDraft({
          ...(sessionDraftAtBoot ?? emptyWorkspaceSessionDraft()),
          dashboard: {
            clientName: nextClientName,
            currentStr: nextCurrent,
            optimalStr: nextOptimal,
            efficiency: nextEfficiency,
            calcSettings: nextCalcSettings,
            showWelcomeTip: !seen,
            showEmployerSemanticsNotice: Boolean(missingEmployerSemantics),
          },
          employeeTargets:
            sessionDraftAtBoot?.employeeTargets ?? emptyWorkspaceSessionDraft().employeeTargets,
        });
      } catch (err) {
        console.error(err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUser, sessionDraftAtBoot]);

  const dismissWelcome = useCallback(() => {
    setShowWelcomeTip(false);
  }, []);

  const dismissEmployerSemanticsNotice = useCallback(() => {
    setShowEmployerSemanticsNotice(false);
    setCalcSettings((prev) => ({ ...prev, employerHourlySemantics: "legacy_data_acknowledged" }));
  }, []);

  const resetDesiredFromCurrent = useCallback(() => {
    setOptimalStr({ ...currentStr });
    setEfficiency((prev) => ({
      matching: { ...prev.matching, target: prev.matching.current },
      classifications: { ...prev.classifications, target: prev.classifications.current },
      salaries: { ...prev.salaries, target: prev.salaries.current },
    }));
  }, [currentStr]);

  /** מצב התחלה: כולל שם לקוח — מנקה גם localStorage במצב dev */
  const resetDashboardToZeroState = useCallback(() => {
    setClientName("");
    setCurrentStr(emptyScenario());
    setOptimalStr(emptyScenario());
    setEfficiency(defaultEfficiency());
    setCalcSettings(defaultCalculatorSettings());
    setShowEmployerSemanticsNotice(false);
    setSaveNotice(null);
    setShowWelcomeTip(false);
    const draft = readWorkspaceSessionDraft() ?? emptyWorkspaceSessionDraft();
    writeWorkspaceSessionDraft({
      ...draft,
      dashboard: {
        ...draft.dashboard,
        clientName: "",
        currentStr: emptyScenario(),
        optimalStr: emptyScenario(),
        efficiency: defaultEfficiency(),
        calcSettings: defaultCalculatorSettings(),
        showWelcomeTip: false,
        showEmployerSemanticsNotice: false,
      },
    });
  }, []);

  useEffect(() => {
    const draft = readWorkspaceSessionDraft() ?? emptyWorkspaceSessionDraft();
    const t = window.setTimeout(() => {
      writeWorkspaceSessionDraft({
        ...draft,
        dashboard: {
          clientName,
          currentStr,
          optimalStr,
          efficiency,
          calcSettings,
          showWelcomeTip,
          showEmployerSemanticsNotice,
        },
      });
    }, 250);
    return () => window.clearTimeout(t);
  }, [
    clientName,
    currentStr,
    optimalStr,
    efficiency,
    calcSettings,
    showWelcomeTip,
    showEmployerSemanticsNotice,
  ]);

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

  const showInsights = hasMeaningfulDashboardInputs(
    currentStr,
    optimalStr,
    efficiency,
    clientName,
    calcSettings,
  );

  const timeWasteDisplayPct = useMemo(() => {
    const w = parseNonNegativeFloat(calcSettings.timeWastePct);
    if (w <= 0 || w >= 100) return 0;
    return w;
  }, [calcSettings.timeWastePct]);

  const grossHoursSidebarCurrent = useMemo(
    () => grossHoursAfterTimeWaste(current.totalHours, timeWasteDisplayPct),
    [current.totalHours, timeWasteDisplayPct],
  );
  const grossHoursSidebarOptimal = useMemo(
    () => grossHoursAfterTimeWaste(optimal.totalHours, timeWasteDisplayPct),
    [optimal.totalHours, timeWasteDisplayPct],
  );

  const currentListedPrice = parseNonNegativeFloat(calcSettings.currentPriceToClient);
  const recommendedVsListedGap =
    currentListedPrice > 0 ? optimal.priceToClient - currentListedPrice : null;
  const efficiencyPotentialX = current.pocket + optimal.grossCost;
  const efficiencyPotentialY = optimal.grossCost > 0 ? (efficiencyPotentialX / optimal.grossCost) * 100 : 0;

  const onCalcSettingChange = useCallback((field: keyof CalculatorSettings, raw: string) => {
    setCalcSettings((prev) => ({ ...prev, [field]: raw }));
  }, []);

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
    try {
      const createdAt = new Date();
      const sessionDraft = readWorkspaceSessionDraft() ?? emptyWorkspaceSessionDraft();
      const pdfBlob = await buildQuotePdf({
        clientName: trimmed,
        createdAt,
        currentStr,
        optimalStr,
        efficiency,
        calcSettings,
        employeeTargets: sessionDraft.employeeTargets,
      });

      const fileName = makeQuotePdfFileName(trimmed, createdAt);
      const storagePath = `${authData.user.id}/${fileName}`;
      const { error: uploadError } = await supabase.storage
        .from("quotes_pdfs")
        .upload(storagePath, pdfBlob, { contentType: "application/pdf", upsert: false });
      if (uploadError) {
        setSaveNotice({ type: "error", message: `העלאת PDF נכשלה: ${uploadError.message}` });
        return;
      }

      const { data: publicUrlData } = supabase.storage.from("quotes_pdfs").getPublicUrl(storagePath);
      const { error } = await supabase.from("quotes").insert({
        user_id: authData.user.id,
        client_name: trimmed,
        pdf_url: publicUrlData.publicUrl,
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
        return;
      }

      setSaveNotice({ type: "success", message: "הצעת המחיר + PDF נשמרו בהצלחה!" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "שגיאה לא צפויה";
      setSaveNotice({ type: "error", message: `שמירה נכשלה: ${msg}` });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-4rem)] bg-slate-50 pb-40" dir="rtl">
      {showEmployerSemanticsNotice ? (
        <div
          className="mb-4 rounded-xl border border-amber-500/45 bg-amber-950/40 px-4 py-3 text-sm text-amber-50 shadow-sm"
          role="status"
        >
          <p className="leading-relaxed">
            נתוני שכר שמורים מהמערכת הקודמת מוצגים כעלות{" "}
            <strong className="text-amber-200">נטו לשעה</strong> (החישובים משתמשים בברוטו מחושב). אם בעבר
            הוזן ברוטו ישירות, יש להזין מחדש כנטו או לעדכן את הערכים.
          </p>
          <button
            type="button"
            onClick={dismissEmployerSemanticsNotice}
            className="mt-2 text-xs font-semibold text-amber-200 underline underline-offset-2 hover:text-amber-100"
          >
            הבנתי, סגור הודעה
          </button>
        </div>
      ) : null}
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#161b46] md:text-4xl md:leading-tight">
              תמחור חברות
            </h1>
          </div>
          <img src="/logo.png" alt="logo" className="h-14 w-auto rounded-lg border border-slate-200 bg-white p-1.5" />
        </div>
      </header>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-100 md:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
          <label className="block min-w-0 flex-1">
            <span className="text-base font-bold text-[#161b46]">שם לקוח / חברה</span>
            <input
              type="text"
              autoComplete="organization"
              placeholder="הזן שם לקוח..."
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="mt-3 w-full max-w-xl rounded-lg border border-[#161b46]/30 bg-white px-3 py-2.5 text-sm text-[#161b46] outline-none ring-[#168db8]/30 placeholder:text-slate-500 focus:border-[#168db8] focus:ring-2"
            />
          </label>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetDashboardToZeroState}
              className="rounded-xl border border-[#161b46]/30 bg-white px-4 py-2.5 text-sm font-medium text-[#161b46] transition hover:border-[#168db8] hover:bg-[#168db8]/10"
            >
              אפס דף (מצב התחלה)
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_min(100%,20rem)] xl:items-start">
        <div className="space-y-6">
          {showWelcomeTip ? <GettingStartedTip onDismiss={dismissWelcome} /> : null}

          <CalculatorSettingsPanel settings={calcSettings} onChange={onCalcSettingChange} />

          <div className="grid gap-7 lg:grid-cols-2">
            <ScenarioStateCard
              title="מצב נתון"
              str={currentStr}
              onFieldChange={onCurrentScenarioField}
              efficiencyBranch="current"
              efficiency={efficiency}
              onEfficiencyCurrent={onEfficiencyCurrent}
              onEfficiencyTarget={onEfficiencyTarget}
            />
            <OutColumn
              title="מצב נתון"
              icon={Gauge}
              tone="slate"
              s={current}
              timeWastePct={timeWasteDisplayPct}
            />
          </div>
          <div className="grid gap-7 lg:grid-cols-2">
            <ScenarioStateCard
              title="מצב רצוי"
              str={optimalStr}
              onFieldChange={onOptimalScenarioField}
              efficiencyBranch="target"
              efficiency={efficiency}
              onEfficiencyCurrent={onEfficiencyCurrent}
              onEfficiencyTarget={onEfficiencyTarget}
              onResetDesiredFromCurrent={resetDesiredFromCurrent}
            />
            <OutColumn
              title="מצב רצוי"
              icon={Target}
              tone="indigo"
              s={optimal}
              timeWastePct={timeWasteDisplayPct}
            />
          </div>

          <section>
            <h2 className="mb-4 text-base font-semibold text-[#161b46]">תוצאות — השוואה בשלוש עמודות</h2>
            {recommendedVsListedGap !== null ? (
              <div className="mb-6">
                <PriceGapHighlight
                  recommendedPrice={optimal.priceToClient}
                  currentPrice={currentListedPrice}
                  gap={recommendedVsListedGap}
                />
              </div>
            ) : null}
            <div className="grid gap-4 lg:grid-cols-3">
              <OutColumn
                title="מצב נתון"
                icon={Gauge}
                tone="slate"
                s={current}
                timeWastePct={timeWasteDisplayPct}
              />
              <OutColumn
                title="מצב רצוי"
                icon={Target}
                tone="indigo"
                s={optimal}
                timeWastePct={timeWasteDisplayPct}
              />
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ring-1 ring-slate-100">
                <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                  <Minus className="h-5 w-5 text-[#168db8]" />
                  <h2 className="text-lg font-semibold text-[#161b46]">הבדל (Gap)</h2>
                </div>
                <div className="mt-4 space-y-3">
                  <GapValue label="עלות ישירה" current={current.directCost} optimal={optimal.directCost} gapRatio="cost" />
                  <GapValue label="עלות ברוטו" current={current.grossCost} optimal={optimal.grossCost} gapRatio="cost" />
                  <GapValue label="תמחור ללקוח" current={current.priceToClient} optimal={optimal.priceToClient} gapRatio="revenue" />
                  <GapValue label="רווח גולמי משוער" current={current.pocket} optimal={optimal.pocket} money />
                  <GapValue label="רווח באחוזים" current={current.profitPctOnGross} optimal={optimal.profitPctOnGross} money={false} />
                  <div className="mt-2 rounded-xl border border-[#168db8]/45 bg-[#168db8]/10 p-3 text-sm text-[#161b46]">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#168db8]">סיכום פוטנציאל</p>
                    <p className="mt-2 font-semibold">פוטנציאל יעילות - {formatMoney(efficiencyPotentialX)}</p>
                    <p className="mt-1 text-xs">אם אהיה יעיל אני יכול תמחר {formatMoney(efficiencyPotentialX)} ולהרוויח אותו הדבר</p>
                    <p className="mt-2 font-semibold">רווח באחוזים לעומת עלות עבודה - {formatCleanNumeric(efficiencyPotentialY)}%</p>
                  </div>
                </div>
              </div>
            </div>
            {showInsights ? <ManagementInsightsBlock lines={managementInsights} /> : null}
          </section>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6">
          <NetGrossAndWasteSidebar
            timeWastePctStr={calcSettings.timeWastePct}
            onTimeWasteChange={(raw) => onCalcSettingChange("timeWastePct", raw)}
            grossHoursCurrent={grossHoursSidebarCurrent}
            grossHoursOptimal={grossHoursSidebarOptimal}
            wastePctDisplay={timeWasteDisplayPct}
          />
        </aside>
      </div>

      {saveNotice?.type === "success" ? (
        <div className="fixed bottom-24 left-4 right-4 z-[60] flex justify-center sm:left-auto sm:right-6 sm:justify-end">
          <div className="rounded-lg border border-[#168db8]/50 bg-[#168db8]/15 px-4 py-2 text-sm font-medium text-[#161b46] shadow-lg backdrop-blur">
            {saveNotice.message}
          </div>
        </div>
      ) : null}

      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-4 text-sm text-slate-500">
            <span className="flex items-center gap-1.5">
              <Wallet className="h-4 w-4 text-slate-500" />
              פער בכיס:{" "}
              <strong className="text-[#161b46]">{formatMoney(optimal.pocket - current.pocket)}</strong>
            </span>
            <span className="flex items-center gap-1.5">
              <TrendingDown className="h-4 w-4 text-slate-500" />
              פער תמחור ללקוח:{" "}
              <strong className="text-[#161b46]">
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
              disabled={
                isSaving || !hasSupabaseCredentials || !sessionUser
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#161b46] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#168db8] disabled:cursor-not-allowed disabled:opacity-50"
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
