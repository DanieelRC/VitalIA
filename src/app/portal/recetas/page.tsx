import { RecipeFilters, RecipeGrid } from "@/components/recipes";
import { PageHeader } from "@/components/ui";
import { listRecipes } from "@/lib/recipes-query";
import { parseAversions } from "@/lib/aversions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Recetas" };

export default async function PortalRecipes({ searchParams }: { searchParams: Promise<{ q?: string; tag?: string; meal?: string }> }) {
  const sp = await searchParams;
  const { data: me } = await (await createClient()).from("my_patient").select("food_aversions").maybeSingle();
  return (
    <>
      <PageHeader title="Recetas" subtitle="Elige recetas que encajen con los equivalentes de tu plan." />
      <RecipeFilters {...sp} />
      <RecipeGrid recipes={await listRecipes(sp, parseAversions(me?.food_aversions))} base="/portal/recetas" />
    </>
  );
}
