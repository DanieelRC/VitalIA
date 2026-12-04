import { notFound } from "next/navigation";
import { getGroups, getLatestAnthropometry, getPatient, type MealPlan } from "@/lib/data";
import { ageFromBirthDate } from "@/lib/nutrition";
import { createClient } from "@/lib/supabase/server";
import { PlanEditor, type StudioConfig } from "./plan-editor";
import { parseAversions } from "@/lib/aversions";

export default async function PlanPage({ params, searchParams }: { params: Promise<{ id: string; planId: string }>; searchParams: Promise<{ calc?: string }> }) {
  const [{ id, planId }, { calc }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const [patient, groups, last, recipes, plan, macroPresets, mealPresets, formulas, factors] = await Promise.all([
    getPatient(id), getGroups(), getLatestAnthropometry(id),
    supabase.from("recipes").select("id, name, meal_time, tags, kcal, ingredients").order("name"),
    planId === "nuevo" ? Promise.resolve({ data: null }) : supabase.from("meal_plans").select("*").eq("id", planId).eq("patient_id", id).single(),
    supabase.from("macro_presets").select("id, name, protein_pct, fat_pct, carbs_pct, note").order("name"),
    supabase.from("meal_presets").select("id, name, meals").order("name"),
    supabase.from("custom_formulas").select("id, name, expression").order("name"),
    supabase.from("custom_factors").select("id, kind, label, value").order("value"),
  ]);
  // Plan nuevo a partir de un cálculo de energía guardado en la calculadora
  const seed = planId === "nuevo" && calc && /^[0-9a-f-]{36}$/.test(calc)
    ? (await supabase.from("calculations").select("inputs").eq("id", calc).eq("patient_id", id).in("kind", ["energia", "macros"]).maybeSingle()).data?.inputs as Record<string, never> | undefined
    : undefined;
  const fromMacros = seed?.tab === "macros";
  const energySeed = seed ? { weight: seed.w, height: seed.h, age: seed.age, lean: seed.lean || undefined, activity: seed.fa, stress: seed.fe, eta_pct: seed.eta,
    ...(fromMacros && Number(seed.kcal) > 0 ? { manual: 1, manual_kcal: Number(seed.kcal) } : {}) } : undefined;
  // Desde la pestaña Macronutrientes: también la distribución (en % o en g/kg)
  const ms = fromMacros ? (seed.ms as { pct?: Record<string, number> } | undefined) : undefined;
  const gk = fromMacros ? (seed.gk as { gkg?: Record<string, number>; rest?: string | null; ref?: string; load?: string; goal?: string } | undefined) : undefined;
  const macroSeed = !fromMacros ? undefined : seed.mmode === "gkg" && gk?.gkg
    ? { mode: "gkg", protein_gkg: gk.gkg.protein, fat_gkg: gk.gkg.fat, carbs_gkg: gk.gkg.carbs, rest: gk.rest ?? null, ref: gk.ref, load: gk.load, goal: gk.goal, protein_g: 0, fat_g: 0, carbs_g: 0 }
    : ms?.pct ? { mode: "porcentaje", protein_pct: ms.pct.protein, fat_pct: ms.pct.fat, carbs_pct: ms.pct.carbs, protein_g: 0, fat_g: 0, carbs_g: 0 } : undefined;
  if (planId !== "nuevo" && !plan.data) notFound();

  const lean = Number(last?.results?.masa_libre_grasa_kg?.value) || undefined;
  return (
    <PlanEditor
      patientId={id}
      planId={planId === "nuevo" ? null : planId}
      initial={plan.data as MealPlan | null}
      energySeed={energySeed}
      macroSeed={macroSeed}
      person={{
        sex: patient.sex ?? "F",
        age: patient.birth_date ? ageFromBirthDate(patient.birth_date) : 30,
        weightKg: Number(last?.weight_kg) || 70,
        heightCm: Number(last?.height_cm) || 165,
        leanKg: lean,
        adjustedKg: Number(last?.results?.peso_ajustado?.value) || undefined,
        missing: !patient.sex || !patient.birth_date || !last?.weight_kg,
      }}
      groups={groups}
      recipes={recipes.data ?? []}
      pathologies={patient.pathologies}
      aversions={parseAversions(patient.food_aversions)}
      config={{
        macroPresets: (macroPresets.data ?? []).map((p) => ({ ...p, protein_pct: Number(p.protein_pct), fat_pct: Number(p.fat_pct), carbs_pct: Number(p.carbs_pct) })),
        mealPresets: (mealPresets.data ?? []) as StudioConfig["mealPresets"],
        formulas: formulas.data ?? [],
        factors: (factors.data ?? []) as StudioConfig["factors"],
      }}
    />
  );
}
