import { MEASURES } from "@/lib/specialties";

const D_MAX = Object.fromEntries(MEASURES.filter((m) => m.group === "d").map((m) => [m.key, m.max]));

/** Los diámetros óseos van en cm; un valor por encima del rango de esa medida solo puede estar en mm (húmero 64 mm → 6.4 cm). */
export const diametersCm = (d: Record<string, number>) =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v > (D_MAX[k] ?? 30) ? Math.round(v * 10) / 100 : v]));
