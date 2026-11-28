// Puntajes Z de crecimiento con el método LMS de la OMS (patrones 2006 de 0–5 años y referencia 2007 de 5–19 años).
// Z = ((X/M)^L − 1) / (L·S). En indicadores de peso (peso/edad, peso/talla, IMC/edad) la OMS corrige más allá de ±3 DE.
import tables from "./tables.json";

export type Sex = "M" | "F";
export type Indicator = "peso_edad" | "talla_edad" | "imc_edad" | "pc_edad" | "peso_longitud" | "peso_talla";
type Row = [number, number, number, number];
const T = tables as unknown as Record<Indicator, Record<Sex, Row[]>> & { source: string };
export const WHO_SOURCE = T.source;

export const INDICATOR_LABEL: Record<Indicator, string> = {
  peso_edad: "Peso para la edad", talla_edad: "Talla para la edad", imc_edad: "IMC para la edad",
  pc_edad: "Perímetro cefálico para la edad", peso_longitud: "Peso para la longitud", peso_talla: "Peso para la talla",
};
const WEIGHT_BASED = new Set<Indicator>(["peso_edad", "imc_edad", "peso_longitud", "peso_talla"]);

/** Rango de la tabla (meses o cm) */
export function range(ind: Indicator, sex: Sex): [number, number] {
  const r = T[ind][sex];
  return [r[0][0], r[r.length - 1][0]];
}

/** L, M, S interpolados linealmente en el eje (edad en meses o longitud en cm). null fuera de la tabla. */
export function lms(ind: Indicator, sex: Sex, x: number): { L: number; M: number; S: number } | null {
  const rows = T[ind][sex];
  if (x < rows[0][0] || x > rows[rows.length - 1][0]) return null;
  const i = rows.findIndex((r) => r[0] >= x);
  if (rows[i][0] === x) return { L: rows[i][1], M: rows[i][2], S: rows[i][3] };
  const a = rows[i - 1], b = rows[i], t = (x - a[0]) / (b[0] - a[0]);
  return { L: a[1] + t * (b[1] - a[1]), M: a[2] + t * (b[2] - a[2]), S: a[3] + t * (b[3] - a[3]) };
}

/** Valor de la medida en un puntaje Z dado (para dibujar las curvas). */
export const valueAt = (p: { L: number; M: number; S: number }, z: number) =>
  p.L === 0 ? p.M * Math.exp(p.S * z) : p.M * (1 + p.L * p.S * z) ** (1 / p.L);

export function zscore(ind: Indicator, sex: Sex, x: number, value: number): number | null {
  const p = lms(ind, sex, x);
  if (!p || !(value > 0)) return null;
  let z = p.L === 0 ? Math.log(value / p.M) / p.S : ((value / p.M) ** p.L - 1) / (p.L * p.S);
  if (WEIGHT_BASED.has(ind) && Math.abs(z) > 3) {
    const s3 = valueAt(p, Math.sign(z) * 3), s2 = valueAt(p, Math.sign(z) * 2);
    z = Math.sign(z) * 3 + (value - s3) / Math.abs(s3 - s2);
  }
  return Math.round(z * 100) / 100;
}

/** Percentil a partir del puntaje Z (normal estándar). */
export function percentile(z: number) {
  // Aproximación de Abramowitz y Stegun para la función de distribución normal
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return Math.round((z > 0 ? 1 - p : p) * 1000) / 10;
}

export type Tone = "bajo" | "normal" | "limite" | "alto";
/** Interpretación según los puntos de corte de la OMS (0–5 años y 5–19 años). */
export function interpret(ind: Indicator, z: number, ageMonths: number): { label: string; tone: Tone } {
  const under5 = ageMonths < 60;
  if (ind === "talla_edad") return z < -3 ? { label: "Talla baja severa", tone: "bajo" } : z < -2 ? { label: "Talla baja", tone: "bajo" } : z > 3 ? { label: "Talla muy alta", tone: "limite" } : { label: "Talla adecuada", tone: "normal" };
  if (ind === "pc_edad") return z < -2 ? { label: "Microcefalia (< −2 DE)", tone: "bajo" } : z > 2 ? { label: "Macrocefalia (> +2 DE)", tone: "alto" } : { label: "Normal", tone: "normal" };
  if (ind === "peso_edad") return z < -3 ? { label: "Bajo peso severo", tone: "bajo" } : z < -2 ? { label: "Bajo peso", tone: "bajo" } : z > 2 ? { label: "Peso elevado: evaluar con IMC o peso/talla", tone: "limite" } : { label: "Peso adecuado", tone: "normal" };
  // IMC/edad y peso/talla
  if (z < -3) return { label: under5 ? "Emaciación severa" : "Delgadez severa", tone: "bajo" };
  if (z < -2) return { label: under5 ? "Emaciación" : "Delgadez", tone: "bajo" };
  if (under5) return z > 3 ? { label: "Obesidad", tone: "alto" } : z > 2 ? { label: "Sobrepeso", tone: "alto" } : z > 1 ? { label: "Riesgo de sobrepeso", tone: "limite" } : { label: "Normal", tone: "normal" };
  return z > 2 ? { label: "Obesidad", tone: "alto" } : z > 1 ? { label: "Sobrepeso", tone: "limite" } : { label: "Normal", tone: "normal" };
}

/** Edad en meses (con decimales) entre la fecha de nacimiento y la medición. */
export function ageInMonths(birth: string | Date, at: Date = new Date()) {
  return Math.max(0, (at.getTime() - new Date(birth).getTime()) / (30.4375 * 864e5));
}

/** Curvas de −3 a +3 DE por mes para graficar. */
export function curves(ind: Indicator, sex: Sex, from: number, to: number, step = 1) {
  const pts: Record<string, number>[] = [];
  for (let x = from; x <= to + 1e-9; x += step) {
    const p = lms(ind, sex, x);
    if (!p) continue;
    const row: Record<string, number> = { x: Math.round(x * 10) / 10 };
    for (const z of [-3, -2, 0, 2, 3]) row[`z${z}`] = Math.round(valueAt(p, z) * 100) / 100;
    pts.push(row);
  }
  return pts;
}
