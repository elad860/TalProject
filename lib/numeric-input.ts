/** Whole non-negative integers only (for parsing counts). */
export function sanitizeNonNegativeIntString(raw: string): string {
  return raw.replace(/\D/g, "");
}

/**
 * Normalize a typed decimal for parsing only (not for controlled-input state).
 * Keeps digits and one "."; commas become "." for locale paste.
 */
function normalizeDecimalStringForParse(s: string): string {
  let t = s.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const firstDot = t.indexOf(".");
  if (firstDot !== -1) {
    t = t.slice(0, firstDot + 1) + t.slice(firstDot + 1).replace(/\./g, "");
  }
  return t;
}

/**
 * Parse for calculations. Incomplete strings like "" or "." yield 0.
 * Input may be a raw string from the field (any length, trailing zeros preserved in UI state).
 */
export function parseNonNegativeFloat(s: string): number {
  const t = s.trim();
  if (t === "" || t === ".") return 0;
  const normalized = normalizeDecimalStringForParse(t);
  if (normalized === "" || normalized === ".") return 0;
  const n = parseFloat(normalized);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, n);
}

export function parseNonNegativeInt(s: string): number {
  const t = sanitizeNonNegativeIntString(s);
  if (t === "") return 0;
  const n = parseInt(t, 10);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}
