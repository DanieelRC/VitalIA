"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireRole } from "@/lib/supabase/server";
import { notifyPatient } from "@/lib/notify-patient";
import type { FormState } from "@/components/form";

const p = (id: string) => `/consultorio/pacientes/${id}/indicaciones`;
const s = z.string().max(500).optional().transform((v) => v || null);

export async function assignSupplement(patientId: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const d = z.object({ supplement_id: z.uuid(), dose: s, schedule: s, notes: s }).safeParse(Object.fromEntries(fd));
  if (!d.success) return { error: "Elige un suplemento." };
  const supabase = await createClient();
  const { error } = await supabase.from("patient_supplements").insert({ ...d.data, patient_id: patientId });
  if (error) return { error: error.message };
  revalidatePath(p(patientId));
  return { ok: "Suplemento indicado." };
}

export async function assignRoutine(patientId: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const d = z.object({
    routine_id: z.union([z.uuid(), z.literal("")]).optional().transform((v) => v || null),
    activity: z.string().trim().max(1000).optional().transform((v) => v || null),
    frequency: s, notes: s,
  }).safeParse(Object.fromEntries(fd));
  if (!d.success || (!d.data.routine_id && !d.data.activity)) return { error: "Elige una rutina o describe la actividad física." };
  const supabase = await createClient();
  const { error } = await supabase.from("patient_routines").insert({ ...d.data, patient_id: patientId });
  if (error) return { error: error.message };
  revalidatePath(p(patientId));
  return { ok: d.data.routine_id ? "Rutina asignada." : "Actividad física indicada." };
}

const task = z.object({
  title: z.string().trim().min(2, "Escribe la tarea").max(200),
  details: z.string().trim().max(2000).optional().transform((v) => v || null),
  due_date: z.string().optional().transform((v) => v || null),
  repeat: z.enum(["", "diaria", "semanal"]).optional().transform((v) => v || null),
});

export async function addTask(patientId: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const d = task.safeParse(Object.fromEntries(fd));
  if (!d.success) return { error: d.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("patient_tasks").insert({ ...d.data, patient_id: patientId });
  if (error) return { error: error.message };
  notifyPatient(patientId, { title: d.data.repeat ? "Tienes un hábito nuevo" : "Tienes una tarea nueva", body: d.data.repeat ? "Tu nutriólogo te propone un hábito para tu día a día." : "Tu nutriólogo te dejó una tarea en tu portal.", url: "/portal", tag: "tareas" });
  revalidatePath(p(patientId));
  return { ok: d.data.repeat ? "Hábito agregado. El paciente lo ve en su portal." : "Tarea agregada. El paciente la ve en su portal." };
}

export async function deleteTask(patientId: string, taskId: string) {
  await requireRole("nutriologo");
  const supabase = await createClient();
  await supabase.from("patient_tasks").delete().eq("id", taskId).eq("patient_id", patientId);
  revalidatePath(p(patientId));
}

export async function toggleAssignment(patientId: string, table: "patient_supplements" | "patient_routines", id: string, active: boolean) {
  await requireRole("nutriologo");
  const supabase = await createClient();
  await supabase.from(table).update({ active }).eq("id", id);
  revalidatePath(p(patientId));
}
