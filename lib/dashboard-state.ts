export type ScenarioStrings = {
  netOpsHours: string;
  avgMonthlyTx: string;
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

export type DashboardWorkspaceRow = {
  user_id: string;
  client_name: string;
  current_scenario: ScenarioStrings;
  optimal_scenario: ScenarioStrings;
  efficiency: Record<EffKey, { current: string; target: string }>;
  getting_started_seen: boolean;
  updated_at?: string;
};

export function hasMeaningfulDashboardInputs(
  currentStr: ScenarioStrings,
  optimalStr: ScenarioStrings,
  efficiency: Record<EffKey, { current: string; target: string }>,
  clientName: string,
): boolean {
  const hasScenario = (s: ScenarioStrings) =>
    Object.values(s).some((v) => String(v).trim() !== "");
  const hasEff = EFF_KEYS.some(
    (k) => efficiency[k].current.trim() !== "" || efficiency[k].target.trim() !== "",
  );
  return hasScenario(currentStr) || hasScenario(optimalStr) || clientName.trim() !== "" || hasEff;
}
