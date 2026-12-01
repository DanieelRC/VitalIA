// Rutina semanal de fuerza: 1RM por ejercicio, intensidad relativa, volumen por grupo muscular y progreso contra el registro anterior.
import { oneRepMaxBrzycki, oneRepMaxEpley } from "./exercise";

export const MUSCLE_GROUPS = [
  { key: "pierna", label: "Pierna" }, { key: "gluteo", label: "Glúteo" }, { key: "pecho", label: "Pecho" }, { key: "espalda", label: "Espalda" },
  { key: "hombro", label: "Hombro" }, { key: "brazo", label: "Brazo" }, { key: "core", label: "Core" }, { key: "otro", label: "Otro" },
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number]["key"];
export const WEEK_DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;

export type StrengthItem = { id: string; day: number; name: string; group: MuscleGroup; sets: number; reps: number; load: number };
export type StrengthWeek = { items: StrengthItem[] };

const r1 = (v: number) => Math.round(v * 10) / 10;
export const exerciseKey = (name: string) => name.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ");

/** Adivina el grupo muscular a partir del texto del catálogo («Piernas», «cuádriceps», «dorsal»…). */
export function guessGroup(text: string | null | undefined): MuscleGroup {
  const t = exerciseKey(text ?? "");
  if (/pierna|cuadri|femoral|isquio|pantorr|gemel|sentadilla|prensa|zancada|desplante|peso muerto/.test(t)) return "pierna";
  if (/glute|cadera/.test(t)) return "gluteo";
  if (/pecho|pector|press de banca|lagartija/.test(t)) return "pecho";
  if (/espalda|dorsal|remo|jalon|dominada|lumbar/.test(t)) return "espalda";
  if (/hombro|deltoid|press militar|elevacion lateral/.test(t)) return "hombro";
  if (/brazo|bicep|tricep|antebrazo|curl/.test(t)) return "brazo";
  if (/core|abdom|plancha|oblicu/.test(t)) return "core";
  return "otro";
}

/** 1RM estimada de una serie (Epley y Brzycki); válida hasta ~12 repeticiones. */
export function itemOneRm(it: Pick<StrengthItem, "load" | "reps">) {
  if (!(it.load > 0) || !(it.reps > 0)) return null;
  const epley = it.reps === 1 ? it.load : oneRepMaxEpley(it.load, it.reps);
  const brzycki = it.reps === 1 ? it.load : it.reps < 37 ? oneRepMaxBrzycki(it.load, it.reps) : NaN;
  return { epley, brzycki: Number.isFinite(brzycki) ? brzycki : null, pct: r1((it.load / epley) * 100), reliable: it.reps <= 12 };
}

/** Cargas de trabajo para porcentajes de la 1RM, redondeadas a 0.5 kg. */
export const loadsFor = (oneRm: number, pcts = [60, 70, 80, 90]) => pcts.map((p) => ({ pct: p, kg: Math.round((oneRm * p) / 50) / 2 }));

export function weekSummary(w: StrengthWeek) {
  const items = w.items.filter((i) => i.name.trim());
  const vol = (i: StrengthItem) => Math.max(0, i.sets) * Math.max(0, i.reps) * Math.max(0, i.load);
  const groups = MUSCLE_GROUPS.map((g) => {
    const its = items.filter((i) => i.group === g.key);
    return { ...g, sets: its.reduce((a, i) => a + Math.max(0, i.sets), 0), volume: Math.round(its.reduce((a, i) => a + vol(i), 0)) };
  }).filter((g) => g.sets > 0);
  const days = WEEK_DAYS.map((label, day) => {
    const its = items.filter((i) => i.day === day);
    return { day, label, exercises: its.length, volume: Math.round(its.reduce((a, i) => a + vol(i), 0)) };
  });
  // Mejor 1RM por ejercicio en la semana (un ejercicio puede repetirse en varios días)
  const best = new Map<string, { name: string; group: MuscleGroup; oneRm: number }>();
  for (const i of items) {
    const rm = itemOneRm(i);
    if (!rm) continue;
    const k = exerciseKey(i.name), cur = best.get(k);
    if (!cur || rm.epley > cur.oneRm) best.set(k, { name: i.name.trim(), group: i.group, oneRm: rm.epley });
  }
  return {
    groups, days, trainingDays: days.filter((d) => d.exercises > 0).length,
    totalVolume: Math.round(items.reduce((a, i) => a + vol(i), 0)), totalSets: items.reduce((a, i) => a + Math.max(0, i.sets), 0),
    best: [...best.values()],
  };
}

/** Compara la 1RM de cada ejercicio con la de un registro anterior. */
export function compareWeeks(now: StrengthWeek, prev: StrengthWeek | null) {
  const before = new Map((prev ? weekSummary(prev).best : []).map((b) => [exerciseKey(b.name), b.oneRm]));
  return weekSummary(now).best.map((b) => {
    const p = before.get(exerciseKey(b.name));
    return { ...b, prev: p ?? null, diffKg: p ? r1(b.oneRm - p) : null, diffPct: p ? r1(((b.oneRm - p) / p) * 100) : null };
  });
}

/** Serie de 1RM por ejercicio a lo largo de los registros guardados (más antiguo primero). */
export function oneRmHistory(records: { date: string; week: StrengthWeek }[]) {
  const rows = [...records].sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ date: r.date, best: weekSummary(r.week).best }));
  const names = new Map<string, string>();
  rows.forEach((r) => r.best.forEach((b) => names.set(exerciseKey(b.name), b.name)));
  return {
    exercises: [...names.entries()].map(([key, name]) => ({ key, name })),
    points: rows.map((r) => ({ date: r.date, ...Object.fromEntries(r.best.map((b) => [exerciseKey(b.name), b.oneRm])) })) as ({ date: string } & Record<string, number>)[],
  };
}

/** Normaliza datos que vienen de un cálculo guardado (jsonb). */
export function parseWeek(v: unknown): StrengthWeek {
  const items = Array.isArray((v as StrengthWeek | null)?.items) ? (v as StrengthWeek).items : [];
  const num = (x: unknown) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  return {
    items: items.slice(0, 120).map((i, n) => ({
      id: String(i.id ?? n), day: Math.min(6, Math.max(0, Math.round(num(i.day)))), name: String(i.name ?? "").slice(0, 120),
      group: (MUSCLE_GROUPS.some((g) => g.key === i.group) ? i.group : "otro") as MuscleGroup,
      sets: num(i.sets), reps: num(i.reps), load: num(i.load),
    })),
  };
}
