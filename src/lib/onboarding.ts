import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Onboarding = { checklist_hidden?: boolean; tours?: Record<string, boolean> };
export type Step = { key: string; label: string; hint: string; href: string; done: boolean };

/** Progreso del tutorial guardado en el perfil (se sincroniza entre dispositivos). */
export async function getOnboarding(): Promise<Onboarding> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return {};
  const { data } = await supabase.from("profiles").select("onboarding").eq("id", user.id).maybeSingle();
  return (data?.onboarding as Onboarding | null) ?? {};
}

/** Lista de inicio del nutriólogo: cada paso se marca solo cuando ya está hecho en el sistema. */
export async function getChecklist(): Promise<{ steps: Step[]; demoId: string | null }> {
  const supabase = await createClient();
  const head = { count: "exact" as const, head: true };
  const [settings, patients, demo, anthro, plans, invited] = await Promise.all([
    supabase.from("clinic_settings").select("specialties, nutritionist_name, license, phone").maybeSingle(),
    supabase.from("patients").select("id", head),
    supabase.from("patients").select("id").eq("is_demo", true).limit(1).maybeSingle(),
    supabase.from("anthropometry").select("id", head),
    supabase.from("meal_plans").select("id", head),
    supabase.from("patients").select("id", head).eq("is_demo", false).not("invited_at", "is", null),
  ]);
  const s = settings.data;
  const demoId = demo.data?.id ?? null;
  const firstPatient = demoId ? `/consultorio/pacientes/${demoId}` : "/consultorio/pacientes";
  const steps: Step[] = [
    { key: "especialidad", label: "Elige tu especialidad", hint: "Adapta medidas, fórmulas y secciones del expediente.", href: "/consultorio/ajustes#especialidad", done: !!s?.specialties?.length },
    { key: "consultorio", label: "Completa los datos del consultorio", hint: "Nombre, cédula y teléfono aparecen en tus PDF y avisos.", href: "/consultorio/ajustes", done: !!(s?.nutritionist_name && s?.license && s?.phone) },
    { key: "paciente", label: "Crea un paciente (o abre el de ejemplo)", hint: "El paciente de ejemplo trae datos ficticios para practicar.", href: firstPatient, done: (patients.count ?? 0) > 0 },
    { key: "medicion", label: "Registra una antropometría", hint: "Se calculan solas las fórmulas de tu especialidad.", href: `${firstPatient}${demoId ? "/antropometria" : ""}`, done: (anthro.count ?? 0) > 0 },
    { key: "plan", label: "Genera un plan alimenticio", hint: "Con equivalentes y menú; el asistente puede proponerlo por ti.", href: `${firstPatient}${demoId ? "/plan" : ""}`, done: (plans.count ?? 0) > 0 },
    { key: "invitar", label: "Invita a un paciente real a su portal", hint: "Verá su plan, registrará comidas y te escribirá.", href: "/consultorio/pacientes/nuevo", done: (invited.count ?? 0) > 0 },
  ];
  return { steps, demoId };
}
