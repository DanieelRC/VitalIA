"use server";
import { revalidatePath } from "next/cache";
import { createClient, requireRole } from "@/lib/supabase/server";
import { ageFromBirthDate, evaluateMeasurement } from "@/lib/nutrition";
import { finalValue, GROUP_COLUMN, isSpecialty, MEASURES, technicalError, type Group } from "@/lib/specialties";
import type { FormState } from "@/components/form";
import { diametersCm } from "./fields";

const num = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 && n < 1000 ? n : undefined;
};

/**
 * Lee cada medida del catálogo: una sola toma (`c_cintura`) o tomas repetidas ISAK (`c_cintura`, `c_cintura__2`, `c_cintura__3`).
 * El valor guardado es la media de 2 tomas o la mediana de 3; las tomas se guardan para calcular el error técnico.
 */
function readMeasures(fd: FormData) {
  const out: Record<Group, Record<string, number>> = { c: {}, s: {}, d: {}, l: {}, b: {} };
  const takes: Record<string, number[]> = {};
  for (const m of MEASURES) {
    const name = `${m.group}_${m.key}`;
    const t = [fd.get(name), fd.get(`${name}__2`), fd.get(`${name}__3`)].map(num).filter((x): x is number => x !== undefined);
    const v = finalValue(t);
    if (v === undefined) continue;
    out[m.group][m.key] = v;
    if (t.length > 1) takes[`${m.group}.${m.key}`] = t;
  }
  out.d = diametersCm(out.d);
  return { out, takes };
}

export async function saveMeasurement(patientId: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireRole("nutriologo");
  const supabase = await createClient();
  const { data: p } = await supabase.from("patients").select("sex, birth_date, lifestyle").eq("id", patientId).single();
  if (!p?.sex || !p.birth_date) return { error: "Registra sexo y fecha de nacimiento del paciente para calcular los indicadores." };

  const { out, takes } = readMeasures(fd);
  for (const m of MEASURES) {
    const v = out[m.group][m.key];
    if (v !== undefined && (v < m.min || v > m.max)) return { error: `${m.label}: ${v} está fuera de rango (${m.min}–${m.max}). Revisa la unidad.` };
  }
  const m = {
    weight_kg: num(fd.get("weight_kg")), height_cm: num(fd.get("height_cm")),
    ...Object.fromEntries((Object.keys(GROUP_COLUMN) as Group[]).map((g) => [GROUP_COLUMN[g], out[g]])),
  } as { weight_kg?: number; height_cm?: number; circumferences: Record<string, number>; skinfolds: Record<string, number>; diameters: Record<string, number>; lengths: Record<string, number>; bia: Record<string, number> };
  if (!m.weight_kg && !m.height_cm) return { error: "Captura al menos peso o talla." };
  const measured_at = String(fd.get("measured_at") || new Date().toISOString().slice(0, 10));
  const usualWeightKg = Number((p.lifestyle as Record<string, string> | null)?.peso_habitual) || null;
  const results: Record<string, { value: number | string; label?: string; method?: string }> = evaluateMeasurement(m, p.sex, ageFromBirthDate(p.birth_date, new Date(measured_at)), { usualWeightKg });

  // Error técnico de medición por grupo (pliegues y resto), con las dos primeras tomas
  const pairs = (pred: (k: string) => boolean) => Object.entries(takes).filter(([k]) => pred(k)).map(([, t]) => [t[0], t[1]] as [number, number]);
  const folds = technicalError(pairs((k) => k.startsWith("s."))), other = technicalError(pairs((k) => !k.startsWith("s.")));
  if (folds) results.etm_pliegues = { value: folds.pct, label: folds.pct <= 5 ? "dentro de ISAK (≤ 5 %)" : "fuera de ISAK (> 5 %)", method: `ETM ${folds.abs} mm` };
  if (other) results.etm_otros = { value: other.pct, label: other.pct <= 1 ? "dentro de ISAK (≤ 1 %)" : "fuera de ISAK (> 1 %)", method: `ETM ${other.abs}` };

  const { error } = await supabase.from("anthropometry").insert({
    patient_id: patientId, measured_at, ...m, takes: Object.keys(takes).length ? takes : null, results, notes: String(fd.get("notes") ?? "") || null,
  });
  if (error) return { error: error.message };
  revalidatePath(`/consultorio/pacientes/${patientId}/antropometria`);
  revalidatePath(`/consultorio/pacientes/${patientId}/evaluacion`);
  return { ok: "Medición guardada y evaluada." };
}

export async function deleteMeasurement(patientId: string, mid: string) {
  await requireRole("nutriologo");
  const supabase = await createClient();
  await supabase.from("anthropometry").delete().eq("id", mid);
  revalidatePath(`/consultorio/pacientes/${patientId}/antropometria`);
}

/** Perfil de evaluación de este paciente (se suma a las especialidades del consultorio). */
export async function setEvalProfile(patientId: string, fd: FormData) {
  await requireRole("nutriologo");
  const v = String(fd.get("eval_profile") ?? "");
  const supabase = await createClient();
  await supabase.from("patients").update({ eval_profile: isSpecialty(v) ? v : null }).eq("id", patientId);
  revalidatePath(`/consultorio/pacientes/${patientId}`, "layout");
}
