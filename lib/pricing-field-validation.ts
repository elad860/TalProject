import type { EffKey } from "@/lib/dashboard-state";
import { parseNonNegativeFloat } from "@/lib/numeric-input";

/** התאמות מעל סף זה — אזהרה (ייתכן ערך לא סביר) */
export const MAX_MATCHING_QTY_PER_HR_WARN = 100;
export const MAX_OTHER_QTY_PER_HR_WARN = 300;
/** עלות נטו לשעה מעל סף — אזהרה בלבד */
export const WARN_EMPLOYER_NET_PER_HR_ABOVE = 1200;

export type FieldValidationLevel = "ok" | "warn" | "error";

/** מזהה מינוס מפורש בשדה (לפני נירמול המספר לחישוב) */
export function rawDecimalLooksNegative(raw: string): boolean {
  const t = raw.trim().replace(/,/g, ".").replace(/\u2212/g, "-");
  if (t === "" || t === "-" || t === ".") return false;
  return /^-/.test(t);
}

export function employerNetHourlyValidation(raw: string): FieldValidationLevel {
  if (rawDecimalLooksNegative(raw)) return "error";
  const n = parseNonNegativeFloat(raw);
  if (n > WARN_EMPLOYER_NET_PER_HR_ABOVE) return "warn";
  return "ok";
}

export function qtyPerHrValidation(raw: string, key: EffKey): FieldValidationLevel {
  const n = parseNonNegativeFloat(raw);
  if (n <= 0) return "ok";
  if (key === "matching" && n > MAX_MATCHING_QTY_PER_HR_WARN) return "warn";
  if (key !== "matching" && n > MAX_OTHER_QTY_PER_HR_WARN) return "warn";
  return "ok";
}

export function validationBorderClass(level: FieldValidationLevel): string {
  if (level === "error") return "border-rose-600/80 ring-rose-500/40";
  if (level === "warn") return "border-amber-600/60 ring-amber-500/35";
  return "";
}
