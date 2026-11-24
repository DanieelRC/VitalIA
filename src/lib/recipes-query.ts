import "server-only";
import { createClient } from "@/lib/supabase/server";
import { recipeImageUrls } from "@/lib/recipe-images";
import { aversionHits, type Aversion } from "@/lib/aversions";

export async function listRecipes({ q, tag, meal }: { q?: string; tag?: string; meal?: string }, aversions: Aversion[] = []) {
  const supabase = await createClient();
  let query = supabase.from("recipes").select("id, name, description, meal_time, tags, kcal, prep_minutes, is_base, equivalents, image_path, ingredients").order("name");
  if (q) query = query.ilike("name", `%${q.replace(/[%_]/g, "")}%`);
  if (tag) query = query.contains("tags", [tag]);
  if (meal) query = query.eq("meal_time", meal);
  const { data } = await query;
  // Alimentos rechazados del paciente: «evitar» oculta la receta; «reducir» la marca
  const rows = (data ?? []).map((r) => ({ r, hits: aversionHits(r, aversions) })).filter((x) => !x.hits.some((a) => a.mode === "evitar"));
  const covers = await recipeImageUrls(supabase, rows.map((x) => x.r));
  // Los ingredientes solo sirven para revisar; no se mandan a la página
  return rows.map(({ r, hits }) => ({
    ...r, ingredients: undefined, cover: covers[r.id] ?? null,
    note: hits.length ? `Con moderación: ${hits.map((a) => a.food).join(", ")}` : null,
  }));
}
