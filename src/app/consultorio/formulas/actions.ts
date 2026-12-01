"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireRole } from "@/lib/supabase/server";
import { patientValues } from "@/lib/nutrition/patient-values";
import { parseWeek, WEEK_DAYS } from "@/lib/nutrition/strength";

const KINDS = ["cuerpo", "energia", "macros", "ejercicio", "fuerza", "somatotipo", "embarazo", "deporte", "formula"] as const;
const PATH = "/consultorio/formulas";

/** Datos del expediente para precargar la calculadora, y los registros de fuerza previos del paciente. */
export async function loadPatientForCalc(patientId: string) {
  await requireRole("nutriologo");
  if (!z.uuid().safeParse(patientId).success) return { error: "Paciente no válido." };
  const supabase = await createClient();
  const [{ data: p }, { data: an }, { data: lab }, { data: strength }] = await Promise.all([
    supabase.from("patients").select("sex, birth_date, lifestyle").eq("id", patientId).maybeSingle(),
    supabase.from("anthropometry").select("measured_at, weight_kg, height_cm, circumferences, skinfolds, diameters, bia, lengths").eq("patient_id", patientId)
      .order("measured_at", { ascending: false }).order("created_at", { ascending: false }).limit(12),
    supabase.from("lab_results").select("values").eq("patient_id", patientId).order("taken_on", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("calculations").select("id, created_at, inputs").eq("patient_id", patientId).eq("kind", "fuerza").order("created_at", { ascending: false }).limit(20),
  ]);
  if (!p) return { error: "No encontré al paciente." };
  const history = (an ?? []).filter((x) => x.weight_kg).map((x) => ({ date: x.measured_at as string, kg: Number(x.weight_kg) }));
  const { values } = patientValues(p as never, (an?.[0] ?? null) as never, history, (lab?.values as Record<string, number>) ?? null);
  return {
    values,
    measuredAt: (an?.[0]?.measured_at as string | undefined) ?? null,
    strength: (strength ?? []).map((s) => ({ id: s.id as string, date: String(s.created_at).slice(0, 10), week: parseWeek((s.inputs as { strength?: unknown })?.strength) })),
  };
}

const saveSchema = z.object({
  patient_id: z.uuid().nullable(),
  kind: z.enum(KINDS),
  title: z.string().trim().min(1, "Escribe un título").max(120),
  note: z.string().trim().max(2000).optional().transform((v) => v || null),
  inputs: z.record(z.string(), z.unknown()),
  results: z.array(z.object({ label: z.string().max(200), value: z.string().max(400) })).max(80),
});

export async function saveCalculation(payload: z.input<typeof saveSchema>) {
  await requireRole("nutriologo");
  const d = saveSchema.safeParse(payload);
  if (!d.success) return { error: d.error.issues[0].message };
  if (JSON.stringify(d.data.inputs).length > 150_000) return { error: "El cálculo es demasiado grande para guardarse." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("calculations").insert({ ...d.data, results: { items: d.data.results } }).select("id").single();
  if (error) return { error: error.code === "42501" ? "No tienes permiso para guardar en ese paciente." : "No se pudo guardar el cálculo." };
  revalidatePath(PATH);
  if (d.data.patient_id) revalidatePath(`/consultorio/pacientes/${d.data.patient_id}/evaluacion`);
  return { ok: true as const, id: data.id as string };
}

export async function assignCalculation(id: string, patientId: string | null) {
  await requireRole("nutriologo");
  if (!z.uuid().safeParse(id).success || (patientId && !z.uuid().safeParse(patientId).success)) return { error: "Datos no válidos." };
  const supabase = await createClient();
  const { error } = await supabase.from("calculations").update({ patient_id: patientId, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: "No se pudo asignar." };
  revalidatePath(PATH);
  if (patientId) revalidatePath(`/consultorio/pacientes/${patientId}/evaluacion`);
  return { ok: true as const };
}

export async function deleteCalculation(id: string) {
  await requireRole("nutriologo");
  if (!z.uuid().safeParse(id).success) return { error: "Datos no válidos." };
  const supabase = await createClient();
  const { error } = await supabase.from("calculations").delete().eq("id", id);
  if (error) return { error: "No se pudo borrar." };
  revalidatePath(PATH);
  return { ok: true as const };
}

/** Convierte la semana de fuerza en una rutina del consultorio y la asigna al paciente (la ve en su portal). */
export async function routineFromWeek(patientId: string, name: string, week: unknown) {
  await requireRole("nutriologo");
  if (!z.uuid().safeParse(patientId).success) return { error: "Elige un paciente." };
  const title = z.string().trim().min(2).max(200).safeParse(name);
  if (!title.success) return { error: "Escribe un nombre para la rutina." };
  const items = parseWeek(week).items.filter((i) => i.name.trim()).sort((a, b) => a.day - b.day).slice(0, 40);
  if (!items.length) return { error: "Agrega al menos un ejercicio." };
  const days = new Set(items.map((i) => i.day)).size;
  const supabase = await createClient();
  const { data: r, error } = await supabase.from("routines").insert({
    name: title.data, type: "anaerobico", level: "intermedio", goal: "Fuerza", notes: null,
    items: items.map((i) => ({
      name: i.name.trim(), sets: i.sets || undefined, reps: i.reps ? String(i.reps) : undefined, load_kg: i.load || undefined, day: i.day,
    })),
  }).select("id").single();
  if (error) return { error: "No se pudo crear la rutina." };
  const { error: e2 } = await supabase.from("patient_routines").insert({
    patient_id: patientId, routine_id: r.id, frequency: `${days} ${days === 1 ? "día" : "días"} por semana (${[...new Set(items.map((i) => WEEK_DAYS[i.day]))].join(", ")})`,
  });
  if (e2) return { error: "La rutina se creó, pero no se pudo asignar al paciente." };
  revalidatePath(`/consultorio/pacientes/${patientId}/indicaciones`);
  return { ok: true as const, routineId: r.id as string };
}
