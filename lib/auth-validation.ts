/** Basic RFC-style check; HTML5 email also validates in the input. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  const t = email.trim();
  return t.length <= 254 && EMAIL_RE.test(t);
}

/** Min length, letter + digit (reasonable default for “secure” without blocking UX). */
export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return "הסיסמה חייבת להכיל לפחות 8 תווים.";
  }
  if (password.length > 128) {
    return "הסיסמה ארוכה מדי.";
  }
  if (!/[a-zA-Zא-ת]/.test(password)) {
    return "הסיסמה חייבת לכלול לפחות אות אחת.";
  }
  if (!/\d/.test(password)) {
    return "הסיסמה חייבת לכלול לפחות ספרה אחת.";
  }
  return null;
}

export function validateRequiredName(value: string, label: string): string | null {
  const t = value.trim();
  if (t.length < 2) {
    return `${label}: יש להזין לפחות 2 תווים.`;
  }
  if (t.length > 200) {
    return `${label}: הטקסט ארוך מדי.`;
  }
  return null;
}
