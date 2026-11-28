import "server-only";
import { after } from "next/server";
import { pushConfigured, sendPush, type PushPayload } from "@/lib/push";
import { createAdminClient, createClient } from "@/lib/supabase/server";

/**
 * Aviso push al paciente cuando el nutriólogo hace algo que le importa (responde, comenta, publica plan, cita).
 * - Se comprueba con la sesión del nutriólogo (RLS) que el paciente es de su consultorio antes de usar el cliente admin.
 * - El texto es genérico: la notificación se ve en la pantalla bloqueada, así que nunca lleva datos clínicos.
 * - Corre después de responder (after): nunca retrasa ni rompe la acción del nutriólogo.
 */
export function notifyPatient(patientId: string, payload: PushPayload) {
  if (!pushConfigured()) return;
  after(async () => {
    try {
      const supabase = await createClient();
      const { data: mine } = await supabase.from("patients").select("id").eq("id", patientId).maybeSingle();
      if (!mine) return;
      const admin = createAdminClient();
      const { data: subs } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("patient_id", patientId);
      for (const s of subs ?? []) {
        if ((await sendPush(s, payload)) === "gone") await admin.from("push_subscriptions").delete().eq("id", s.id);
      }
    } catch {
      // Un aviso que falla no debe afectar lo que el nutriólogo guardó
    }
  });
}
