"use server";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/form";
import { preconsultSchema } from "@/lib/preconsult";
import { createClient, requireRole } from "@/lib/supabase/server";

/** El paciente envía su cuestionario previo a la consulta. RLS solo permite insertarlo en su propio expediente. */
export async function submitPreconsult(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireRole("paciente");
  const d = preconsultSchema.safeParse({ ...Object.fromEntries(fd), sintomas: fd.getAll("sintomas") });
  if (!d.success) return { error: "Elige qué tanto pudiste seguir tu plan (1 a 5)." };
  const supabase = await createClient();
  const { error } = await supabase.from("preconsult_forms").insert({ patient_id: s.patientId, answers: d.data });
  if (error) return { error: "No se pudo enviar. Intenta de nuevo." };
  revalidatePath("/portal");
  revalidatePath("/portal/citas");
  return { ok: "¡Gracias! Tu nutriólogo lo leerá antes de tu cita." };
}
