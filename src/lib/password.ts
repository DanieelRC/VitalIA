// Reglas de contraseña compartidas por el formulario (medidor) y el servidor (validación).
// Coinciden con Supabase Auth: mínimo 8 caracteres, con letras y números.
import { z } from "zod";

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

const COMMON = ["password", "contraseña", "contrasena", "12345678", "123456789", "qwerty", "abc12345", "vitalia", "nutricion", "nutriologo", "11111111", "00000000"];

export type PasswordCheck = { key: string; label: string; ok: boolean; required: boolean };

export function passwordChecks(pw: string): PasswordCheck[] {
  return [
    { key: "len", label: `Al menos ${PASSWORD_MIN} caracteres`, ok: pw.length >= PASSWORD_MIN, required: true },
    { key: "letter", label: "Al menos una letra", ok: /\p{L}/u.test(pw), required: true },
    { key: "digit", label: "Al menos un número", ok: /\d/.test(pw), required: true },
    { key: "case", label: "Mayúsculas y minúsculas", ok: /\p{Lu}/u.test(pw) && /\p{Ll}/u.test(pw), required: false },
    { key: "symbol", label: "Un símbolo (por ejemplo ! ? # $ %)", ok: /[^\p{L}\d\s]/u.test(pw), required: false },
    { key: "long", label: "12 caracteres o más", ok: pw.length >= 12, required: false },
  ];
}

export const STRENGTH_LABELS = ["Muy débil", "Débil", "Aceptable", "Segura", "Muy segura"] as const;

/** 0 = muy débil … 4 = muy segura. Si falta una regla obligatoria, nunca pasa de «Débil». */
export function passwordStrength(pw: string): number {
  if (!pw) return 0;
  const checks = passwordChecks(pw);
  const lower = pw.toLowerCase();
  if (COMMON.some((c) => lower.includes(c)) || /^(.)\1+$/.test(pw)) return 0;
  if (checks.some((c) => c.required && !c.ok)) return pw.length >= 4 ? 1 : 0;
  const extras = checks.filter((c) => !c.required && c.ok).length;
  return Math.min(4, 2 + extras - (extras === 3 ? 1 : 0) + (pw.length >= 16 ? 1 : 0));
}

/** Esquema para el servidor, con mensajes claros. */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `La contraseña necesita al menos ${PASSWORD_MIN} caracteres`)
  .max(PASSWORD_MAX, `La contraseña puede tener hasta ${PASSWORD_MAX} caracteres`)
  .regex(/\p{L}/u, "La contraseña necesita al menos una letra")
  .regex(/\d/, "La contraseña necesita al menos un número");
