import { ExchangeFinder } from "@/components/exchange-finder";
import { Card, PageHeader } from "@/components/ui";
import { getGroups, groupLabel, type MealPlan } from "@/lib/data";
import { createClient, requireRole } from "@/lib/supabase/server";
import { aversionHits, parseAversions } from "@/lib/aversions";

export const metadata = { title: "Intercambios" };

export default async function ExchangesPage() {
  const s = await requireRole("paciente");
  const supabase = await createClient();
  const [groups, { data: allFoods }, { data: plan }, { data: me }] = await Promise.all([
    getGroups(),
    supabase.from("foods").select("name, portion, group_code, kcal").not("group_code", "is", null).order("name"),
    supabase.from("meal_plans").select("meals").eq("patient_id", s.patientId!).eq("status", "activo").maybeSingle(),
    supabase.from("my_patient").select("food_aversions").maybeSingle(),
  ]);
  // Alimentos rechazados: los de «evitar» no se ofrecen; los de «reducir» se señalan
  const aversions = parseAversions(me?.food_aversions);
  const foods = (allFoods ?? []).flatMap((f) => {
    const hits = aversionHits(f.name, aversions);
    if (hits.some((a) => a.mode === "evitar")) return [];
    return [hits.length ? { ...f, name: `${f.name} (con moderación)` } : f];
  });
  const used = new Set(((plan?.meals ?? []) as MealPlan["meals"]).flatMap((m) => Object.entries(m.equivalents ?? {}).filter(([, v]) => v > 0).map(([k]) => k)));
  const planGroups = used.size ? [...used] : groups.map((g) => g.code);

  return (
    <>
      <PageHeader title="Intercambios" subtitle="¿No tienes un alimento o se te antoja otro? Cámbialo por uno del mismo grupo sin salirte de tu plan." />
      <Card><ExchangeFinder foods={foods ?? []} groups={groups.map((g) => ({ code: g.code, label: groupLabel(g) }))} planGroups={planGroups} /></Card>
    </>
  );
}
