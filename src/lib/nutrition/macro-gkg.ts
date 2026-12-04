// Distribución de macronutrientes en gramos por kilo (nutrición deportiva).
// La fuente de verdad son los g/kg; un macro puede ser el «resto» y absorber la energía que falta.
// Sin «resto», la energía del plan es la suma de los gramos.
import { KCAL } from "./macros";
import { MACRO_KEYS, type MacroKey, type MacroState } from "./macro-solver";
import { ATHLETE_GOALS, TRAINING_LOADS, type AthleteGoal, type TrainingLoad } from "./clinical";

export type GkgRef = "peso" | "mlg";
export type GkgState = { gkg: Record<MacroKey, number>; rest: MacroKey | null; ref: GkgRef; load: TrainingLoad; goal: AthleteGoal };

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

export const DEFAULT_GKG: GkgState = { gkg: { protein: 1.8, fat: 1, carbs: 5 }, rest: "fat", ref: "peso", load: "moderado", goal: "mantener" };

/** Rangos deportivos (ISSN / ACSM) en g/kg según carga y objetivo. Lípidos: 0.8–1.5 g/kg. */
export function sportRanges(load: TrainingLoad, goal: AthleteGoal): Record<MacroKey, [number, number]> {
  const l = TRAINING_LOADS.find((x) => x.key === load) ?? TRAINING_LOADS[1];
  const g = ATHLETE_GOALS.find((x) => x.key === goal) ?? ATHLETE_GOALS[0];
  return { protein: [g.protein[0], g.protein[1]], carbs: [l.carbs[0], l.carbs[1]], fat: [0.8, 1.5] };
}

/**
 * Resuelve gramos, kcal y % de cada macro. `targetKcal` es la energía del paso 1 (GET o manual):
 * solo se usa si hay un macro «resto». `refKg` es el peso (o masa libre de grasa) de referencia.
 */
export function solveGkg(state: GkgState, targetKcal: number, refKg: number) {
  const ref = refKg > 0 ? refKg : 0;
  const fixedKcal = MACRO_KEYS.filter((k) => k !== state.rest).reduce((a, k) => a + state.gkg[k] * ref * KCAL[k], 0);
  const restKcal = state.rest ? targetKcal - fixedKcal : 0;
  const energy = state.rest ? Math.max(0, targetKcal) : fixedKcal;
  const rows = MACRO_KEYS.map((key) => {
    const g = key === state.rest ? Math.max(0, restKcal) / KCAL[key] : state.gkg[key] * ref;
    const kcal = g * KCAL[key];
    return { key, g: r1(g), gkg: ref > 0 ? r2(g / ref) : 0, kcal: Math.round(kcal), pct: energy > 0 ? r1((kcal * 100) / energy) : 0, isRest: key === state.rest };
  });
  return {
    rows,
    energy: Math.round(energy),
    /** Diferencia de la suma de gramos contra la energía del paso 1 (solo sin «resto»). */
    diffKcal: state.rest ? 0 : Math.round(fixedKcal - targetKcal),
    /** Los macros fijos ya superan la energía: el «resto» quedaría negativo. */
    overflowKcal: state.rest && restKcal < 0 ? Math.round(-restKcal) : 0,
  };
}

/** Avisos de la distribución en g/kg contra los rangos deportivos. */
export function gkgWarnings(state: GkgState, solved: ReturnType<typeof solveGkg>) {
  const ranges = sportRanges(state.load, state.goal);
  const label: Record<MacroKey, string> = { protein: "Proteína", fat: "Lípidos", carbs: "Hidratos" };
  const out: string[] = [];
  if (solved.overflowKcal) out.push(`Proteína e hidratos ya suman ${solved.overflowKcal} kcal más que la energía del plan: baja algún g/kg o sube la energía.`);
  for (const r of solved.rows) {
    const [lo, hi] = ranges[r.key];
    if (r.g > 0 && (r.gkg < lo || r.gkg > hi)) out.push(`${label[r.key]} ${r.gkg} g/kg fuera del rango deportivo (${lo}–${hi} g/kg).`);
  }
  const fat = solved.rows.find((r) => r.key === "fat")!;
  if (solved.energy > 0 && fat.pct < 20 && !solved.overflowKcal) out.push(`Lípidos al ${fat.pct} % de la energía: por debajo de 20 % puede afectar la función hormonal.`);
  return out;
}

/** Pasa de % a g/kg (al cambiar de modo): conserva los gramos actuales. */
export function gkgFromPct(ms: MacroState, kcal: number, refKg: number, base: GkgState = DEFAULT_GKG): GkgState {
  if (!(kcal > 0) || !(refKg > 0)) return base;
  const gkg = Object.fromEntries(MACRO_KEYS.map((k) => [k, Math.round(((kcal * ms.pct[k]) / 100 / KCAL[k] / refKg) * 20) / 20])) as Record<MacroKey, number>;
  return { ...base, gkg };
}

/** Pasa de g/kg a % (al volver al modo porcentaje). */
export function pctFromGkg(solved: ReturnType<typeof solveGkg>): MacroState {
  const pct = Object.fromEntries(solved.rows.map((r) => [r.key, r.pct])) as Record<MacroKey, number>;
  // Que sume exactamente 100: el redondeo se lo queda el último
  if (solved.energy > 0) pct.carbs = r1(100 - pct.protein - pct.fat);
  return { pct, locks: { protein: null, fat: null, carbs: null } };
}

/** Punto medio del rango deportivo (para «Aplicar rango medio»). */
export function applySportMidpoints(state: GkgState): GkgState {
  const r = sportRanges(state.load, state.goal);
  const mid = (k: MacroKey) => Math.round(((r[k][0] + r[k][1]) / 2) * 20) / 20;
  return { ...state, gkg: { protein: mid("protein"), carbs: mid("carbs"), fat: mid("fat") } };
}
