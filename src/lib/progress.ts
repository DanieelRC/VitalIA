import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type LogRow = { logged_at: string; weight_kg?: number | null; waist_cm?: number | null; hip_cm?: number | null; adherence?: number | null; exercise_minutes?: number | null; notes?: string | null };

/**
 * Un registro por día: si ya hay uno de esa fecha se completa (los datos nuevos reemplazan a los anteriores
 * y los vacíos no borran nada). Así el peso rápido de Inicio y el formulario de Progreso no se duplican.
 */
export async function saveDayProgress(supabase: SupabaseClient, patientId: string, row: LogRow) {
  const filled = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== undefined && v !== ""));
  const { data: existing } = await supabase.from("progress_logs").select("id").eq("patient_id", patientId).eq("logged_at", row.logged_at)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  return existing
    ? supabase.from("progress_logs").update(filled).eq("id", existing.id)
    : supabase.from("progress_logs").insert({ ...filled, patient_id: patientId });
}
