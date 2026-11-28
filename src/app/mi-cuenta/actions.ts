"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/form";
import { createClient, getSession } from "@/lib/supabase/server";

async function patientSession() {
  const s = await getSession();
  if (!s || s.role !== "paciente") redirect("/login?next=/mi-cuenta");
  return s;
}

export async function cancelRequest(id: string) {
  await patientSession();
  const supabase = await createClient();
  await supabase.rpc("cancel_my_request", { p_id: id });
  revalidatePath("/mi-cuenta");
}

const score = z.union([z.literal(""), z.coerce.number().int().min(1).max(5)]).optional().transform((v) => (v === "" || v == null ? null : v));

export async function saveReview(clinicId: string, _: FormState, fd: FormData): Promise<FormState> {
  await patientSession();
  const p = z.object({
    rating: z.coerce.number().int().min(1, "Elige de 1 a 5 estrellas").max(5),
    trato: score, claridad: score, resultados: score, puntualidad: score,
    comment: z.string().trim().max(1500).optional(),
  }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("reviews").upsert({ clinic_id: clinicId, ...p.data, comment: p.data.comment || null }, { onConflict: "clinic_id,user_id" });
  if (error) return { error: /row-level|policy/i.test(error.message) ? "Aún no puedes calificar a este nutriólogo." : error.message };
  revalidatePath("/mi-cuenta");
  revalidatePath("/nutriologos", "layout");
  return { ok: "¡Gracias! Tu reseña ya es pública con tu nombre abreviado." };
}

/** Termina el vínculo con el consultorio actual: el expediente se queda con el nutriólogo (obligación legal). */
export async function endLink() {
  await patientSession();
  const supabase = await createClient();
  await supabase.rpc("end_my_link");
  revalidatePath("/", "layout");
  redirect("/mi-cuenta?desvinculado=1");
}
