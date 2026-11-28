"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, requireRole } from "@/lib/supabase/server";
import { planError } from "@/lib/plan";
import { evaluateMeasurement } from "@/lib/nutrition";

/** Guarda parte del progreso del tutorial (recorridos vistos, lista oculta). */
export async function saveOnboarding(patch: { checklist_hidden?: boolean; tours?: Record<string, boolean> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  // Los recorridos se fusionan con los ya vistos
  if (patch.tours) {
    const { data } = await supabase.from("profiles").select("onboarding").eq("id", user.id).maybeSingle();
    patch = { ...patch, tours: { ...((data?.onboarding as { tours?: Record<string, boolean> } | null)?.tours ?? {}), ...patch.tours } };
  }
  await supabase.rpc("set_onboarding", { p_patch: patch });
  revalidatePath("/consultorio");
}

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 864e5).toISOString().slice(0, 10);

/** Crea un paciente de ejemplo con datos ficticios (3 mediciones, laboratorios y una nota SOAP) para practicar. */
export async function createDemoPatient() {
  const s = await requireRole("nutriologo");
  const supabase = await createClient();
  const { data: existing } = await supabase.from("patients").select("id").eq("is_demo", true).limit(1).maybeSingle();
  if (existing) redirect(`/consultorio/pacientes/${existing.id}`);

  const { data: p, error } = await supabase.from("patients").insert({
    full_name: "Paciente de ejemplo (ficticio)", email: `demo+${s.clinicId}@vitalia.invalid`, is_demo: true,
    birth_date: "1990-05-14", sex: "F", occupation: "Oficinista", goal: "Bajar grasa corporal y mejorar energía",
    pathologies: ["Resistencia a la insulina"], allergies: [], medications: "Metformina 850 mg cada 12 h",
    family_history: "Madre con diabetes tipo 2", personal_history: "Sin cirugías",
    lifestyle: { actividad: "Camina 20 min, 3 días por semana", sueno: "6 h", agua: "1 L al día", peso_habitual: "70" },
    diet_history: "Desayuna poco, come fuera entre semana, cena tarde. Le gustan los antojitos y el pan dulce.",
  }).select("id").single();
  if (error || !p) throw new Error(planError(error?.message ?? "") ?? "No se pudo crear el paciente de ejemplo.");

  const m = (daysAgo: number, w: number, waist: number, folds: number) => {
    const row = {
      weight_kg: w, height_cm: 162, circumferences: { cintura: waist, cadera: 104, brazo: 30.5, muneca: 15.2 },
      skinfolds: { triceps: 24 + folds, biceps: 12 + folds / 2, subescapular: 22 + folds, suprailiaco: 25 + folds }, diameters: {}, lengths: {}, bia: {},
    };
    return { ...row, patient_id: p.id, measured_at: iso(daysAgo), notes: "Medición de ejemplo", results: evaluateMeasurement(row, "F", 36, { usualWeightKg: 70 }) };
  };
  await supabase.from("anthropometry").insert([m(84, 72.4, 92, 4), m(42, 70.9, 89.5, 2), m(7, 69.6, 87, 0)]);
  await supabase.from("lab_results").insert({ patient_id: p.id, taken_on: iso(10), values: { glucosa: 104, hba1c: 5.9, colesterol_total: 212, trigliceridos: 186, hdl: 41, ldl: 134, albumina: 4.2, creatinina: 0.8 }, notes: "Laboratorios de ejemplo" });
  await supabase.from("consultations").insert({
    patient_id: p.id, consulted_at: new Date(Date.now() - 7 * 864e5).toISOString(), reason: "Seguimiento",
    subjective: "Refiere más energía; le cuesta cenar temprano. Antojos por la tarde.",
    objective: "Peso 69.6 kg (−2.8 kg en 3 meses), cintura 87 cm.",
    assessment: "Buena respuesta; resistencia a la insulina con triglicéridos altos.",
    plan: "Mantener 1 600 kcal, colación con proteína por la tarde, cena antes de las 9 p. m.",
  });
  revalidatePath("/consultorio", "layout");
  redirect(`/consultorio/pacientes/${p.id}`);
}

/** Borra el paciente de ejemplo y todo lo que se le registró. */
export async function deleteDemoPatient() {
  await requireRole("nutriologo");
  const supabase = await createClient();
  await supabase.from("patients").delete().eq("is_demo", true);
  revalidatePath("/consultorio", "layout");
  redirect("/consultorio");
}
