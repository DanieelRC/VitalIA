import { z } from "zod";

/** Cuestionario previo a la consulta: lo llena el paciente y alimenta la "S" (subjetivo) del SOAP. */

export const SYMPTOMS = [
  "Hambre entre comidas", "Antojos o ansiedad por comer", "Inflamación o gases", "Estreñimiento", "Diarrea",
  "Acidez o reflujo", "Cansancio", "Dormí mal", "Dolor de cabeza", "Mareo",
] as const;

export const preconsultSchema = z.object({
  apego: z.coerce.number().int().min(1).max(5),
  dificil: z.string().trim().max(600).optional().transform((v) => v || undefined),
  logros: z.string().trim().max(600).optional().transform((v) => v || undefined),
  sintomas: z.array(z.enum(SYMPTOMS)).max(SYMPTOMS.length).default([]),
  cambios: z.string().trim().max(600).optional().transform((v) => v || undefined),
  dudas: z.string().trim().max(800).optional().transform((v) => v || undefined),
});
export type PreconsultAnswers = z.infer<typeof preconsultSchema>;

const ADHERENCE = ["", "casi nada", "poco", "a medias", "casi todo", "todo"];

/** Texto para el nutriólogo, el borrador SOAP y el copiloto. Siempre se presenta como lo que dijo el paciente. */
export function preconsultText(a: Partial<PreconsultAnswers>): string[] {
  const L: string[] = [];
  if (a.apego) L.push(`Apego percibido al plan: ${a.apego}/5 (${ADHERENCE[a.apego]})`);
  if (a.logros) L.push(`Lo que le funcionó: ${a.logros}`);
  if (a.dificil) L.push(`Lo que se le dificultó: ${a.dificil}`);
  if (a.sintomas?.length) L.push(`Síntomas: ${a.sintomas.join(", ")}`);
  if (a.cambios) L.push(`Cambios (medicamentos, actividad, salud): ${a.cambios}`);
  if (a.dudas) L.push(`Dudas para la consulta: ${a.dudas}`);
  return L;
}
