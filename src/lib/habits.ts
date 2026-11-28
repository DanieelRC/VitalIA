/** Hábitos (tareas que se repiten): cálculo de constancia sin juicios, solo días hechos. */

export type Repeat = "diaria" | "semanal";

const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** Lunes de la semana de una fecha YYYY-MM-DD */
export const mondayOf = (ymd: string) => addDays(ymd, -((new Date(`${ymd}T12:00:00Z`).getUTCDay() + 6) % 7));

/**
 * Estado de un hábito con sus días marcados.
 * - diaria: hecho hoy, y los últimos `span` días (más viejo → hoy).
 * - semanal: hecho esta semana, y las últimas `span` semanas.
 */
export function habitStatus(repeat: Repeat, checkedDays: string[], today: string, span = 7) {
  const set = new Set(checkedDays);
  if (repeat === "diaria") {
    const days = Array.from({ length: span }, (_, i) => addDays(today, i - span + 1)).map((day) => ({ day, done: set.has(day) }));
    return { doneNow: set.has(today), periods: days, count: days.filter((d) => d.done).length };
  }
  const thisWeek = mondayOf(today);
  const weeks = Array.from({ length: span }, (_, i) => addDays(thisWeek, (i - span + 1) * 7)).map((start) => {
    const end = addDays(start, 6);
    return { day: start, done: checkedDays.some((d) => d >= start && d <= end) };
  });
  return { doneNow: weeks[weeks.length - 1].done, periods: weeks, count: weeks.filter((w) => w.done).length };
}
