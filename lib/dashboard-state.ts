export type ScenarioStrings = {
  netOpsHours: string;
  avgMonthlyTx: string;
  /** קלט מסך: עלות עובד לשעה נטו — בחישובים משתמשים בברוטו מחושב */
  employerHourly: string;
  pricingMultiplierPct: string;
};

export type EffKey = "matching" | "classifications" | "salaries";

export const EFF_KEYS: EffKey[] = ["matching", "classifications", "salaries"];

export const EFF_LABELS: Record<EffKey, string> = {
  matching: "התאמה",
  classifications: "סיווגים",
  salaries: "משכורות",
};

export function emptyScenario(): ScenarioStrings {
  return {
    netOpsHours: "",
    avgMonthlyTx: "",
    employerHourly: "",
    pricingMultiplierPct: "",
  };
}

export function defaultEfficiency(): Record<EffKey, { current: string; target: string }> {
  return {
    matching: { current: "", target: "" },
    classifications: { current: "", target: "" },
    salaries: { current: "", target: "" },
  };
}

/** Saved UI settings — does not replace ScenarioStrings; persisted separately. */
export type CalculatorSettings = {
  /** אחוז ביטול זמן להצגת שעות ברוטו (ברירת מחדל 33) */
  timeWastePct: string;
  /** מחיר נוכחי ללקוח (אופציונלי) — להשוואה מול תמחור מצב רצוי */
  currentPriceToClient: string;
  /**
   * מקור נתוני שכר לשעה: net = קלט נטו (נוכחי); legacy_data_acknowledged = הוצגה הודעת מיגרציה חד-פעמית.
   * אם השדה חסר ב-JSON ישן — הממשק מניח נטו אך מציג הודעה.
   */
  employerHourlySemantics?: "net" | "legacy_data_acknowledged";
};

export function defaultCalculatorSettings(): CalculatorSettings {
  return {
    timeWastePct: "",
    currentPriceToClient: "",
    employerHourlySemantics: "net",
  };
}

export type DashboardWorkspaceRow = {
  user_id: string;
  client_name: string;
  current_scenario: ScenarioStrings;
  optimal_scenario: ScenarioStrings;
  efficiency: Record<EffKey, { current: string; target: string }>;
  getting_started_seen: boolean;
  settings?: CalculatorSettings | Record<string, unknown>;
  updated_at?: string;
};

export function hasMeaningfulDashboardInputs(
  currentStr: ScenarioStrings,
  optimalStr: ScenarioStrings,
  efficiency: Record<EffKey, { current: string; target: string }>,
  clientName: string,
  calcSettings?: CalculatorSettings,
): boolean {
  const hasScenario = (s: ScenarioStrings) =>
    Object.values(s).some((v) => String(v).trim() !== "");
  const hasEff = EFF_KEYS.some(
    (k) => efficiency[k].current.trim() !== "" || efficiency[k].target.trim() !== "",
  );
  const hasPriceCompare = Boolean(calcSettings?.currentPriceToClient?.trim());
  return (
    hasScenario(currentStr) ||
    hasScenario(optimalStr) ||
    clientName.trim() !== "" ||
    hasEff ||
    hasPriceCompare
  );
}
