"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireRole } from "@/lib/supabase/server";

/** El paciente marca o desmarca una de sus tareas. La función de la base solo toca sus propias tareas y solo `done_at`. */
export async function setTaskDone(taskId: string, done: boolean) {
  await requireRole("paciente");
  if (!z.uuid().safeParse(taskId).success) return { error: "Tarea no válida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_task_done", { p_task: taskId, p_done: done });
  if (error) return { error: "No se pudo guardar. Intenta de nuevo." };
  revalidatePath("/portal");
  return { ok: true };
}

/** Marca o desmarca un hábito (tarea que se repite) en un día: hoy o hasta 2 días atrás. */
export async function checkHabit(taskId: string, day: string, done: boolean) {
  await requireRole("paciente");
  if (!z.uuid().safeParse(taskId).success || !z.iso.date().safeParse(day).success) return { error: "Dato no válido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_habit", { p_task: taskId, p_day: day, p_done: done });
  if (error || !data) return { error: "No se pudo guardar. Intenta de nuevo." };
  revalidatePath("/portal");
  return { ok: true };
}
