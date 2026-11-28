// Esquema y cálculo de una orden de soporte nutricional: lo comparten el formulario (en vivo) y el guardado en el servidor.
import { z } from "zod";
import { ENTERAL_ACCESS, ENTERAL_TYPES, PARENTERAL_ACCESS, enteral, parenteral } from "./support";

const pos = z.coerce.number().positive().max(100000);
const opt = z.coerce.number().min(0).max(100000).optional();
const goals = z.object({ kcal: pos, protein_g: pos, fluid_ml: pos });

export const orderSchema = z.object({
  route: z.enum(["enteral", "parenteral", "mixta"]),
  weightKg: z.coerce.number().min(1).max(400),
  goals,
  /** En mixta, parte de la energía y proteína que cubre la enteral (0–1) */
  enteralShare: z.coerce.number().min(0.05).max(0.95).optional(),
  enteral: z.object({
    type: z.enum(Object.keys(ENTERAL_TYPES) as [keyof typeof ENTERAL_TYPES, ...(keyof typeof ENTERAL_TYPES)[]]),
    access: z.enum(Object.keys(ENTERAL_ACCESS) as [keyof typeof ENTERAL_ACCESS, ...(keyof typeof ENTERAL_ACCESS)[]]).optional(),
    method: z.enum(["continua", "intermitente", "bolo"]),
    kcalPerMl: opt, proteinGPerL: opt, osmolality: opt, water: z.coerce.number().min(0).max(1).optional(),
    hours: z.coerce.number().min(1).max(24).optional(), feeds: z.coerce.number().int().min(1).max(12).optional(),
    startRate: opt, stepRate: opt, stepHours: opt,
  }).optional(),
  parenteral: z.object({
    access: z.enum(Object.keys(PARENTERAL_ACCESS) as [keyof typeof PARENTERAL_ACCESS, ...(keyof typeof PARENTERAL_ACCESS)[]]).optional(),
    hours: z.coerce.number().min(8).max(24),
    dextrose: z.object({ pct: z.coerce.number().min(5).max(70), ml: z.coerce.number().min(0).max(5000) }),
    aminoacids: z.object({ pct: z.coerce.number().min(3).max(20), ml: z.coerce.number().min(0).max(5000) }),
    lipids: z.object({ pct: z.coerce.number().refine((v) => [10, 20, 30].includes(v)), ml: z.coerce.number().min(0).max(1000) }),
    otherMl: opt, electrolytesMeq: opt,
  }).optional(),
  notes: z.string().trim().max(2000).optional(),
});
export type OrderInput = z.infer<typeof orderSchema>;

/** Reparte las metas entre la vía enteral y la parenteral (mixta) y calcula ambas. Se usa igual en el navegador y al guardar. */
export function computeOrder(o: OrderInput) {
  const share = o.route === "mixta" ? (o.enteralShare ?? 0.5) : o.route === "enteral" ? 1 : 0;
  const part = (f: number) => ({ kcal: o.goals.kcal * f, protein_g: o.goals.protein_g * f, fluid_ml: o.goals.fluid_ml * f });
  const e = share > 0 && o.enteral ? enteral({ ...o.enteral, weightKg: o.weightKg, goals: part(share) }) : null;
  const p = share < 1 && o.parenteral ? parenteral({ ...o.parenteral, weightKg: o.weightKg }) : null;
  return { enteral: e, parenteral: p };
}
