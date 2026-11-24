// Alimentos rechazados por el paciente: el nutriólogo decide si se evitan o se reducen (máx. N veces por semana).
import { z } from "zod";

export type AversionMode = "evitar" | "reducir";
export type Aversion = { food: string; mode: AversionMode; max_week: number };

export const aversionsSchema = z
  .array(z.object({
    food: z.string().trim().min(2).max(60),
    mode: z.enum(["evitar", "reducir"]),
    max_week: z.coerce.number().int().min(0).max(21).default(1),
  }))
  .max(40);

/** Lee el valor guardado (jsonb) sin fallar si viene vacío o malformado. */
export function parseAversions(v: unknown): Aversion[] {
  const r = aversionsSchema.safeParse(v);
  return r.success ? r.data : [];
}

/** Minúsculas, sin acentos ni signos. */
export function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9ñ\s]/g, " ").replace(/\s+/g, " ").trim();
}

// Singular simple en español: «sardinas» → «sardina», «limones» → «limon», «nueces» → «nuez»
function singular(w: string): string {
  if (w.length > 4 && w.endsWith("ces")) return w.slice(0, -3) + "z";
  if (w.length > 4 && /[^aeiou]es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s")) return w.slice(0, -1);
  return w;
}
const words = (s: string) => normalize(s).split(" ").filter(Boolean).map(singular);

/**
 * ¿El texto menciona el alimento? Compara palabra por palabra (sin acentos y en singular), así «jitomate»
 * encuentra «jitomate saladet» y «sardina» encuentra «Sardinas en tomate», pero «col» no encuentra «colación».
 */
export function mentions(text: string, food: string): boolean {
  const t = words(text);
  const f = words(food);
  if (!f.length) return false;
  for (let i = 0; i + f.length <= t.length; i++) if (f.every((w, j) => t[i + j] === w)) return true;
  return false;
}

export type RecipeLike = { name: string; ingredients?: { name?: string }[] | null };

/** Alimentos rechazados que contiene una receta (nombre o ingredientes) o un texto libre. */
export function aversionHits(item: RecipeLike | string, aversions: Aversion[]): Aversion[] {
  const texts = typeof item === "string" ? [item] : [item.name, ...(item.ingredients ?? []).map((i) => i?.name ?? "")];
  return aversions.filter((a) => texts.some((t) => t && mentions(t, a.food)));
}

export type MenuCell = { day: number; meal: number; recipe_id?: string | null; text?: string };

/**
 * Revisa el menú cíclico: qué celdas tienen alimentos a evitar y cuántas veces por semana aparece cada uno
 * de los alimentos a reducir (una vez por comida, aunque la receta lo nombre varias veces).
 */
export function checkMenu(menu: MenuCell[], recipes: Map<string, RecipeLike>, aversions: Aversion[]) {
  const avoided: { day: number; meal: number; foods: string[] }[] = [];
  const counts = new Map<string, number>();
  for (const cell of menu) {
    const r = cell.recipe_id ? recipes.get(cell.recipe_id) : undefined;
    const hits = [...new Set([...(r ? aversionHits(r, aversions) : []), ...(cell.text ? aversionHits(cell.text, aversions) : [])])];
    const avoid = hits.filter((a) => a.mode === "evitar").map((a) => a.food);
    if (avoid.length) avoided.push({ day: cell.day, meal: cell.meal, foods: avoid });
    for (const a of hits) if (a.mode === "reducir") counts.set(a.food, (counts.get(a.food) ?? 0) + 1);
  }
  // Las veces se cuentan por semana del menú (días 1 a 7)
  const weeks = Math.max(1, Math.ceil(Math.max(0, ...menu.map((c) => c.day)) / 7));
  const exceeded = aversions
    .filter((a) => a.mode === "reducir" && (counts.get(a.food) ?? 0) > a.max_week * weeks)
    .map((a) => ({ food: a.food, count: counts.get(a.food) ?? 0, max: a.max_week * weeks }));
  return { avoided, counts, exceeded };
}

/** Texto corto para el copiloto y las tarjetas: «evitar: cebolla, salmón · reducir: papaya (máx. 1/sem)». */
export function describeAversions(list: Aversion[]): string {
  const avoid = list.filter((a) => a.mode === "evitar").map((a) => a.food);
  const reduce = list.filter((a) => a.mode === "reducir").map((a) => `${a.food} (máx. ${a.max_week}/sem)`);
  return [avoid.length ? `evitar: ${avoid.join(", ")}` : "", reduce.length ? `reducir: ${reduce.join(", ")}` : ""].filter(Boolean).join(" · ") || "ninguno registrado";
}
