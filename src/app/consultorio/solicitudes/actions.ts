"use server";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/form";
import { planError } from "@/lib/plan";
import { createClient, requireRole } from "@/lib/supabase/server";
import { localToISO } from "@/lib/time";

const num = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim().replace(",", "."); return s === "" ? null : Number(s); };
const when = (v: FormDataEntryValue | null) => (String(v ?? "").length >= 16 ? localToISO(String(v)) : null);

export async function acceptRequest(id: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_request", {
    p_id: id, p_price: num(fd.get("price")), p_start: when(fd.get("start")), p_minutes: num(fd.get("minutes")) ?? 60, p_reply: String(fd.get("reply") ?? ""),
  });
  if (error) {
    if (error.message.includes("VINCULADO_OTRO")) return { error: "Esta persona sigue vinculada a otro consultorio. Debe terminar ese vínculo desde su cuenta antes de que la aceptes." };
    if (error.code === "23P01") return { error: "Ese horario ya está ocupado en tu agenda. Elige otro." };
    return { error: planError(error.message) ?? error.message };
  }
  revalidatePath("/consultorio/solicitudes");
  return { ok: "Aceptada: ya es tu paciente. Lo encuentras en Pacientes con su cita." };
}

export async function respondRequest(id: string, status: "contrapropuesta" | "rechazada", _: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const reply = String(fd.get("reply") ?? "").trim();
  if (status === "rechazada" && reply.length < 5) return { error: "Escribe un mensaje breve para la persona." };
  const supabase = await createClient();
  const { data } = await supabase.rpc("respond_request", { p_id: id, p_status: status, p_price: num(fd.get("price")), p_start: when(fd.get("start")), p_reply: reply });
  if (!data) return { error: "La solicitud ya no está abierta." };
  revalidatePath("/consultorio/solicitudes");
  return { ok: status === "rechazada" ? "Solicitud rechazada." : "Contrapropuesta enviada." };
}
