/**
 * Display-only helpers — do not modify core net-hour or cost math from computeScenario().
 * "שעות ברוטו" after time waste: net ÷ (1 − waste%), waste in [0, 100).
 */

export const DEFAULT_TIME_WASTE_PCT = 33;
export const DEFAULT_OFFICE_MONTHLY_HOURS = 182;

/**
 * Gross-equivalent hours for reporting: net hours adjusted for idle/waste share.
 * Formula: net / (1 − waste/100). If waste invalid, returns netHours unchanged.
 */
export function grossHoursAfterTimeWaste(netHours: number, timeWastePct: number): number {
  if (!Number.isFinite(netHours) || netHours < 0) return 0;
  const w = Math.min(Math.max(0, timeWastePct), 99.99);
  const denom = 1 - w / 100;
  if (denom <= 0) return netHours;
  return netHours / denom;
}
