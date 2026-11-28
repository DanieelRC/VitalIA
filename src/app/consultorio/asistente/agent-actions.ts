"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addTask, assignRoutine, assignSupplement } from "@/app/consultorio/pacientes/[id]/indicaciones/actions";
import { saveMeasurement } from "@/app/consultorio/pacientes/[id]/antropometria/actions";
import { LABS } from "@/lib/nutrition/labs";
import { notifyPatient } from "@/lib/notify-patient";
import { createClient, requireRole } from "@/lib/supabase/server";
import { CLINIC_TZ, localToISO } from "@/lib/time";

// Acciones que propone el agente del nutriólogo. El modelo nunca las ejecuta: llegan aquí solo cuando el nutriólogo
// pulsa «Confirmar» en la tarjeta. Todo se vuelve a validar con zod y se guarda con la sesión del nutriólogo (RLS).

type Result = { ok?: string; href?: string; error?: string };
const base = (id: string) => `/consultorio/pacientes/${id}`;
const short = z.string().trim().max(500).optional();
const nums = z.record(z.string(), z.number().positive().max(1000)).optional();

const action = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("cita"), paciente: z.uuid(), inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/), minutos: z.number().int().min(15).max(240), motivo: short }),
  z.object({ tipo: z.literal("tarea"), paciente: z.uuid(), titulo: z.string().trim().min(2).max(200), detalle: z.string().max(2000).optional(), repeticion: z.enum(["diaria", "semanal"]).optional(), fecha: z.iso.date().optional() }),
  z.object({ tipo: z.literal("suplemento"), paciente: z.uuid(), suplemento_id: z.uuid(), dosis: short, horario: short, notas: short }),
  z.object({ tipo: z.literal("rutina"), paciente: z.uuid(), rutina_id: z.uuid().optional(), actividad: z.string().max(1000).optional(), frecuencia: short, notas: short }),
  z.object({ tipo: z.literal("medicion"), paciente: z.uuid(), fecha: z.iso.date(), peso_kg: z.number().min(2).max(400).optional(), talla_cm: z.number().min(40).max(250).optional(), circunferencias: nums, pliegues: nums, notas: z.string().max(2000).optional() }),
  z.object({ tipo: z.literal("laboratorio"), paciente: z.uuid(), fecha: z.iso.date(), valores: z.record(z.string(), z.number().min(0).max(100000)), notas: z.string().max(2000).optional() }),
]);

const fd = (o: Record<string, string | number | undefined | null>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "") f.set(k, String(v));
  return f;
};
const asResult = (r: { ok?: string; error?: string } | null, href: string): Result => (r?.error ? { error: r.error } : { ok: r?.ok ?? "Listo.", href });

export async function applyAgentAction(input: unknown): Promise<Result> {
  await requireRole("nutriologo");
  const parsed = action.safeParse(input);
  if (!parsed.success) return { error: "La propuesta no es válida. Pide al asistente que la prepare de nuevo." };
  const a = parsed.data;
  const supabase = await createClient();
  // El paciente debe ser del consultorio (RLS): si no se ve, no existe para este nutriólogo
  const { data: pt } = await supabase.from("patients").select("id").eq("id", a.paciente).maybeSingle();
  if (!pt) return { error: "No encontré a ese paciente en tu consultorio." };

  switch (a.tipo) {
    case "cita": {
      const start = localToISO(a.inicio);
      if (new Date(start) < new Date()) return { error: "Esa fecha ya pasó." };
      const { error } = await supabase.from("appointments").insert({
        patient_id: a.paciente, starts_at: start, ends_at: new Date(new Date(start).getTime() + a.minutos * 60e3).toISOString(), status: "confirmada", reason: a.motivo || null,
      });
      if (error) return { error: error.code === "23P01" ? "Ese horario se empalma con otra cita." : "No se pudo agendar." };
      const when = new Intl.DateTimeFormat("es-MX", { timeZone: CLINIC_TZ, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(start));
      notifyPatient(a.paciente, { title: "Tienes una cita nueva", body: `Te esperamos el ${when}.`, url: "/portal/citas", tag: "cita-nueva" });
      revalidatePath("/consultorio/agenda");
      return { ok: `Cita agendada: ${when}`, href: "/consultorio/agenda" };
    }
    case "tarea":
      return asResult(await addTask(a.paciente, null, fd({ title: a.titulo, details: a.detalle, due_date: a.fecha, repeat: a.repeticion })), `${base(a.paciente)}/indicaciones`);
    case "suplemento":
      return asResult(await assignSupplement(a.paciente, null, fd({ supplement_id: a.suplemento_id, dose: a.dosis, schedule: a.horario, notes: a.notas })), `${base(a.paciente)}/indicaciones`);
    case "rutina":
      return asResult(await assignRoutine(a.paciente, null, fd({ routine_id: a.rutina_id, activity: a.actividad, frequency: a.frecuencia, notes: a.notas })), `${base(a.paciente)}/indicaciones`);
    case "medicion": {
      const f = fd({ measured_at: a.fecha, weight_kg: a.peso_kg, height_cm: a.talla_cm, notes: a.notas });
      for (const [k, v] of Object.entries(a.circunferencias ?? {})) f.set(`c_${k}`, String(v));
      for (const [k, v] of Object.entries(a.pliegues ?? {})) f.set(`s_${k}`, String(v));
      return asResult(await saveMeasurement(a.paciente, null, f), `${base(a.paciente)}/antropometria`);
    }
    case "laboratorio": {
      const known = new Set(LABS.map((l) => l.key));
      const values = Object.fromEntries(Object.entries(a.valores).filter(([k]) => known.has(k)));
      if (!Object.keys(values).length) return { error: "No hay resultados reconocidos para guardar." };
      const { error } = await supabase.from("lab_results").insert({ patient_id: a.paciente, taken_on: a.fecha, values, notes: a.notas?.trim() || null });
      if (error) return { error: "No se pudieron guardar los resultados." };
      revalidatePath(`${base(a.paciente)}/laboratorios`);
      return { ok: "Resultados de laboratorio guardados.", href: `${base(a.paciente)}/laboratorios` };
    }
  }
}
