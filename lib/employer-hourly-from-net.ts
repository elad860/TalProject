/**
 * Hourly employer cost used in pricing formulas: gross (ברוטו) derived from net (נטו) input.
 * Represents approximate employer on-costs (הפרשות); adjust constant if firm policy differs.
 */
export const DEFAULT_EMPLOYER_ON_COST_PCT = 30;

export function employerGrossHourlyFromNet(
  netPerHour: number,
  onCostPct: number = DEFAULT_EMPLOYER_ON_COST_PCT,
): number {
  if (!Number.isFinite(netPerHour) || netPerHour <= 0) return 0;
  const pct = Math.max(0, onCostPct);
  return netPerHour * (1 + pct / 100);
}
