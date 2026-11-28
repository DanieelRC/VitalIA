"use server";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/form";
import { TOLERANCE } from "@/lib/nutrition/support";
import { computeOrder, orderSchema } from "@/lib/nutrition/support-order";
import { createClient, requireRole } from "@/lib/supabase/server";

export async function saveOrder(patientId: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  let raw: unknown;
  try { raw = JSON.parse(String(fd.get("payload") ?? "{}")); } catch { return { error: "Datos no válidos." }; }
  const parsed = orderSchema.safeParse(raw);
  if (!parsed.success) return { error: `Revisa ${parsed.error.issues[0].path.join(" › ")}: ${parsed.error.issues[0].message}` };
  const o = parsed.data;
  if (o.route !== "parenteral" && !o.enteral) return { error: "Completa la parte enteral." };
  if (o.route !== "enteral" && !o.parenteral) return { error: "Completa la parte parenteral." };
  const computed = computeOrder(o);
  const supabase = await createClient();
  const { error } = await supabase.from("nutrition_support_orders").insert({
    patient_id: patientId, route: o.route, weight_kg: o.weightKg, goals: { ...o.goals, enteral_share: o.enteralShare ?? null },
    enteral: o.route === "parenteral" ? null : o.enteral, parenteral: o.route === "enteral" ? null : o.parenteral,
    computed, notes: o.notes || null,
  });
  if (error) return { error: error.message };
  revalidatePath(`/consultorio/pacientes/${patientId}/soporte`);
  return { ok: "Orden de soporte guardada." };
}

export async function setOrderStatus(patientId: string, orderId: string, status: "activa" | "suspendida" | "terminada") {
  await requireRole("nutriologo");
  const supabase = await createClient();
  await supabase.from("nutrition_support_orders").update({
    status, ended_on: status === "terminada" ? new Date().toISOString().slice(0, 10) : null, updated_at: new Date().toISOString(),
  }).eq("id", orderId).eq("patient_id", patientId);
  revalidatePath(`/consultorio/pacientes/${patientId}/soporte`);
}

export async function saveLog(patientId: string, orderId: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const n = (k: string) => { const v = String(fd.get(k) ?? "").trim().replace(",", "."); return v === "" ? null : Number(v); };
  const day = String(fd.get("day") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Elige el día." };
  const delivered = n("delivered_ml");
  if (delivered == null || !Number.isFinite(delivered) || delivered < 0) return { error: "Anota el volumen administrado." };
  const tolerance = fd.getAll("tolerance").map(String).filter((t) => (TOLERANCE as readonly string[]).includes(t));
  const supabase = await createClient();
  const { error } = await supabase.from("nutrition_support_logs").upsert({
    order_id: orderId, patient_id: patientId, day, delivered_ml: delivered, residual_ml: n("residual_ml"), glucose: n("glucose"),
    tolerance, notes: String(fd.get("notes") ?? "").trim().slice(0, 1000) || null,
  }, { onConflict: "order_id,day" });
  if (error) return { error: error.message };
  revalidatePath(`/consultorio/pacientes/${patientId}/soporte`);
  return { ok: "Seguimiento del día guardado." };
}
