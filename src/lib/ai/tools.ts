import "server-only";
import { ENTERAL_TYPES, enteral, parenteral, parenteralFromGoals, suggestGoals, type EnteralInput, type EnteralType, type ParenteralInput } from "@/lib/nutrition/support";
import { tool } from "ai";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ageFromBirthDate, energyFormulas, mealDistributionPresets, splitEquivalentsByMeals, suggestDailyEquivalents, type EnergyFormula, type Group } from "@/lib/nutrition";
import { LABS } from "@/lib/nutrition/labs";
import {
  calcAthlete, calcBody, calcExpression, calcIdealWeight, calcPerKg, calcStrength, calcWeightProjection, calcEnergy, calcEquivalents, calcExercise, calcLabs, calcMacros, calcPregnancy, calcSomatotype,
  type CalcResult,
} from "./calc";
import { evidenceGuard } from "./evidence";
import { freeSlots, type Availability } from "@/lib/slots";
import { CATEGORY_LABEL, evaluateAll, FORMULA_BY_ID, FORMULAS as REGISTRY, INPUTS, runFormula, type Category, type FormulaDef, type FormulaResult, type InputKey, type Values } from "@/lib/nutrition/registry";
import { patientValues } from "@/lib/nutrition/patient-values";
import { CLINIC_TZ, isoToLocal, localToISO, todayLocal } from "@/lib/time";
import { evolutionCard, patientCard } from "./patient-cards";

const sexo = z.enum(["hombre", "mujer"]).describe("Sexo biológico");
const peso = z.number().min(2).max(400).describe("Peso en kg");
const talla = z.number().min(40).max(250).describe("Talla en cm");
const edad = z.number().min(0).max(120).describe("Edad en años");
const FORMULAS = Object.keys(energyFormulas) as [EnergyFormula, ...EnergyFormula[]];
const mm = z.number().min(1).max(80);


/**
 * Herramientas del asistente del nutriólogo. Todas son de solo lectura: calculan con las fórmulas de la app
 * o leen el expediente con la sesión del propio nutriólogo (RLS). `onCard` recibe cada resultado para guardarlo.
 */
export function proTools(supabase: SupabaseClient, onCard: (c: CalcResult) => void, conversation: string, current?: { id: string; weightKg?: number }) {
  const guard = evidenceGuard(conversation);
  const card = (c: CalcResult) => { onCard(c); guard.add(JSON.stringify(c)); return c; };
  const give = (c: CalcResult | { error: string }) => ("error" in c ? c : card(c));
  /** Acepta el id o el nombre del paciente. Con varios homónimos devuelve la lista para que el modelo pregunte cuál. */
  const resolvePatient = async (ref: string): Promise<{ id: string } | { error: string }> => {
    const v = ref.trim();
    // Copiloto de consulta: "actual" es el paciente del expediente abierto
    if (current && (v === current.id || /^(el |la )?(paciente )?(actual|en consulta|este|esta)$|^(el |la )?paciente$/i.test(v))) return { id: current.id };
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) && !/^0{8}-/.test(v)) return { id: v };
    const q = v.replace(/[%_,()\\]/g, " ").trim();
    if (q.length < 2 || /^0{8}-/.test(v)) return { error: "Indica el nombre del paciente." };
    const { data } = await supabase.from("patients").select("id, full_name").eq("active", true).ilike("full_name", `%${q}%`).order("full_name").limit(6);
    if (!data?.length) return { error: `No hay ningún paciente activo que coincida con "${q}". Dilo así y pide el nombre correcto.` };
    if (data.length > 1) return { error: `Hay ${data.length} pacientes que coinciden: ${data.map((d) => d.full_name).join(", ")}. Pregunta al nutriólogo a cuál se refiere.` };
    return { id: data[0].id as string };
  };
  const patientName = async (id: string) => (id === current?.id ? "Paciente en consulta" : ((await supabase.from("patients").select("full_name").eq("id", id).maybeSingle()).data?.full_name as string | undefined) ?? "Paciente");
  const groups = async () => ((await supabase.from("equivalent_groups").select("code, name, subgroup, kcal, protein_g, fat_g, carbs_g").order("sort")).data ?? []) as Group[];

  return {
    calcular_gasto_energetico: tool({
      description: "Calcula el gasto energético basal (GEB) y total (GET) con las fórmulas de la app (Harris-Benedict, Mifflin-St Jeor, FAO/OMS, Schofield, Valencia, Owen, Katch-McArdle, Cunningham) y las fórmulas propias del consultorio. Requiere sexo, peso, talla y edad.",
      inputSchema: z.object({
        sexo, peso_kg: peso, talla_cm: talla, edad,
        masa_libre_grasa_kg: z.number().min(1).max(200).optional().describe("Necesaria para Katch-McArdle y Cunningham"),
        formulas: z.array(z.enum(FORMULAS)).optional().describe("Fórmulas a usar; si se omite, se calculan todas para comparar"),
        factor_actividad: z.number().min(1).max(2.5).optional().describe("1.2 sedentario, 1.375 ligera, 1.55 moderada, 1.725 intensa, 1.9 muy intensa"),
        factor_estres: z.number().min(0.5).max(3).optional(),
        eta_pct: z.number().min(0).max(20).optional().describe("Efecto térmico de los alimentos, % del GEB (10 por defecto)"),
        ajuste_kcal: z.number().min(-2000).max(2000).optional().describe("kcal que se suman o restan al GET (p. ej. -500 para déficit)"),
      }),
      execute: async (p) => {
        const bad = guard.check({ peso_kg: p.peso_kg, talla_cm: p.talla_cm, edad: p.edad, masa_libre_grasa_kg: p.masa_libre_grasa_kg }, p.sexo);
        if (bad) return bad;
        const { data } = await supabase.from("custom_formulas").select("name, expression").order("created_at");
        return card(calcEnergy({ ...p, propias: p.formulas?.length ? [] : (data ?? []) }));
      },
    }),

    evaluar_composicion_corporal: tool({
      description: "Evalúa antropometría: IMC, peso ideal y ajustado, índices cintura-cadera y cintura-estatura, complexión, % de grasa por pliegues (Durnin-Womersley, Jackson-Pollock), masa grasa y magra, masa muscular (Lee).",
      inputSchema: z.object({
        sexo, edad, peso_kg: peso, talla_cm: talla,
        cintura_cm: z.number().min(30).max(250).optional(), cadera_cm: z.number().min(30).max(250).optional(),
        muneca_cm: z.number().min(8).max(30).optional(), brazo_cm: z.number().min(10).max(80).optional(), pantorrilla_cm: z.number().min(15).max(80).optional(),
        pliegues_mm: z.object({
          triceps: mm.optional(), biceps: mm.optional(), subescapular: mm.optional(), suprailiaco: mm.optional(), abdominal: mm.optional(),
          muslo: mm.optional(), pecho: mm.optional(), axilar: mm.optional(), pantorrilla: mm.optional(),
        }).optional().describe("Pliegues cutáneos en mm"),
      }),
      execute: async (p) => guard.check({ peso_kg: p.peso_kg, talla_cm: p.talla_cm, edad: p.edad, cintura_cm: p.cintura_cm, cadera_cm: p.cadera_cm, ...p.pliegues_mm }, p.sexo) ?? card(calcBody(p)),
    }),

    distribuir_macronutrientes: tool({
      description: "Convierte una distribución de macronutrientes a gramos, kcal, % y g/kg, y valora si está dentro de los rangos aceptables (AMDR). Cada macronutriente puede ir en porcentaje o en g/kg: p. ej. proteína 1.6 g/kg (unidad g_por_kg) con lípidos 30 % (unidad_lipidos porcentaje). Una sola llamada basta: no calcules gramos aparte.",
      inputSchema: z.object({
        kcal: z.number().min(500).max(8000).describe("Energía total del plan"),
        peso_kg: peso.optional().describe("Obligatorio si alguna unidad es g_por_kg"),
        unidad: z.enum(["porcentaje", "g_por_kg"]).describe("Unidad de la proteína (y de los demás si no se indica otra)"),
        unidad_lipidos: z.enum(["porcentaje", "g_por_kg"]).optional(), unidad_hidratos: z.enum(["porcentaje", "g_por_kg"]).optional(),
        proteina: z.number().min(0).max(100), lipidos: z.number().min(0).max(100),
        hidratos: z.number().min(0).max(100).optional().describe("Si se omite, completa la energía restante"),
      }),
      execute: async (p) => {
        // Entradas tolerantes: el modelo suele omitir el peso o mezclar unidades
        const q = { ...p, peso_kg: p.peso_kg ?? current?.weightKg, hidratos: p.hidratos || undefined };
        const notes: string[] = [];
        for (const [k, unitKey, name] of [["proteina", "unidad", "proteína"], ["lipidos", "unidad_lipidos", "lípidos"], ["hidratos", "unidad_hidratos", "hidratos"]] as const) {
          const unit = (k === "proteina" ? q.unidad : q[unitKey] ?? q.unidad), v = q[k];
          if (unit === "g_por_kg" && v != null && v > 12) {
            if (k === "proteina") return { error: `${v} g/kg de proteína no es plausible. Si es porcentaje usa unidad "porcentaje".` };
            (q as Record<string, unknown>)[unitKey] = "porcentaje";
            notes.push(`${name} ${v} se interpretó como porcentaje.`);
          }
        }
        const bad = guard.check({ kcal: q.kcal, peso_kg: q.peso_kg });
        if (bad) return bad;
        const res = calcMacros(q);
        if (notes.length) res.avisos = [...(res.avisos ?? []), ...notes];
        // Sin resultados = entrada incompleta: se le explica al modelo y no se muestra tarjeta
        return res.resultados.length ? card(res) : { error: `${res.avisos?.[0] ?? "Entrada incompleta."} Repite la llamada incluyendo peso_kg con el peso del expediente o de la conversación.` };
      },
    }),

    calcular_equivalentes: tool({
      description: "Propone equivalentes diarios por grupo del SMAE para una meta de energía y macronutrientes, con su adecuación, y opcionalmente los reparte por tiempos de comida.",
      inputSchema: z.object({
        kcal: z.number().min(500).max(8000), proteina_g: z.number().min(0).max(600), lipidos_g: z.number().min(0).max(500), hidratos_g: z.number().min(0).max(1200),
        tiempos: z.array(z.object({ nombre: z.string().max(40), porcentaje: z.number().min(0).max(100) })).max(8).optional().describe("Tiempos de comida con su % de la energía (deben sumar 100)"),
      }),
      execute: async (p) => guard.check({ kcal: p.kcal }) ?? card(calcEquivalents(p, await groups())),
    }),

    interpretar_laboratorios: tool({
      description: `Compara resultados de laboratorio con los rangos de referencia de la app. Analitos: ${LABS.map((l) => `${l.key} (${l.unit})`).join(", ")}.`,
      inputSchema: z.object({ valores: z.array(z.object({ analito: z.string().max(30), valor: z.number() })).min(1).max(20) }),
      execute: async (p) => guard.check(Object.fromEntries(p.valores.map((v) => [v.analito, v.valor]))) ?? card(calcLabs(Object.fromEntries(p.valores.map((v) => [v.analito, v.valor])))),
    }),

    calcular_ejercicio: tool({
      description: "Frecuencia cardiaca máxima (Tanaka y 220 − edad), zonas de entrenamiento por Karvonen y gasto energético de una sesión por MET.",
      inputSchema: z.object({
        edad, fc_reposo: z.number().min(30).max(130).optional(), peso_kg: peso.optional(),
        met: z.number().min(1).max(25).optional(), minutos: z.number().min(1).max(600).optional(),
      }),
      execute: async (p) => guard.check({ edad: p.edad, fc_reposo: p.fc_reposo, peso_kg: p.peso_kg, met: p.met, minutos: p.minutos }) ?? card(calcExercise(p)),
    }),

    calcular_somatotipo: tool({
      description: "Somatotipo antropométrico de Heath-Carter (endomorfia, mesomorfia, ectomorfia) y coordenadas de la somatocarta.",
      inputSchema: z.object({
        peso_kg: peso, talla_cm: talla,
        pliegue_triceps_mm: mm, pliegue_subescapular_mm: mm, pliegue_supraespinal_mm: mm, pliegue_pantorrilla_mm: mm,
        diametro_humero_cm: z.number().min(3).max(12), diametro_femur_cm: z.number().min(5).max(15),
        brazo_flexionado_cm: z.number().min(15).max(70), pantorrilla_cm: z.number().min(20).max(70),
      }),
      execute: async (p) => guard.check(p) ?? card(calcSomatotype({
        weightKg: p.peso_kg, heightCm: p.talla_cm, triceps: p.pliegue_triceps_mm, subscapular: p.pliegue_subescapular_mm,
        supraspinale: p.pliegue_supraespinal_mm, calfSkinfold: p.pliegue_pantorrilla_mm, humerus: p.diametro_humero_cm,
        femur: p.diametro_femur_cm, armFlexed: p.brazo_flexionado_cm, calf: p.pantorrilla_cm,
      })),
    }),

    calcular_embarazo: tool({
      description: "Ganancia de peso recomendada en el embarazo según el IMC pregestacional (IOM 2009), peso esperado a la semana indicada y energía adicional por trimestre.",
      inputSchema: z.object({
        peso_pregestacional_kg: peso, talla_cm: talla, semana: z.number().int().min(1).max(42), peso_actual_kg: peso.optional(),
      }),
      execute: async (p) => guard.check(p) ?? card(calcPregnancy(p)),
    }),

    calcular_deportista: tool({
      description: "Metas de hidratos, proteína y lípidos en g/kg y g/día para deportistas según carga de entrenamiento y objetivo (ISSN / ACSM).",
      inputSchema: z.object({
        peso_kg: peso,
        carga: z.enum(["ligero", "moderado", "alto", "muy_alto"]).describe("ligero: baja intensidad · moderado: ~1 h/día · alto: 1–3 h/día · muy_alto: >4 h/día"),
        objetivo: z.enum(["mantener", "hipertrofia", "deficit"]),
      }),
      execute: async (p) => guard.check({ peso_kg: p.peso_kg }) ?? card(calcAthlete(p)),
    }),

    calcular_peso_teorico: tool({
      description: "Peso teórico o ideal (Lorentz, Hamwi, Robinson, Devine, IMC 22), rango de peso saludable y, si se da el peso actual, IMC, % del peso teórico y peso ajustado. Úsala para cualquier pregunta de peso ideal, teórico, saludable o ajustado.",
      inputSchema: z.object({ sexo, talla_cm: talla, peso_kg: peso.optional().describe("Peso actual, si se conoce") }),
      execute: async (p) => guard.check({ talla_cm: p.talla_cm, peso_kg: p.peso_kg }, p.sexo) ?? card(calcIdealWeight(p)),
    }),

    proyectar_peso: tool({
      description: "Calcula cuántas semanas tomaría llegar a un peso meta con un déficit o superávit diario (kcal) o un ritmo semanal (kg). Si no se da ritmo, usa uno conservador y lo avisa.",
      inputSchema: z.object({
        peso_actual_kg: peso, peso_meta_kg: peso,
        diferencia_kcal_dia: z.number().min(50).max(2000).optional().describe("Déficit o superávit diario en kcal (valor positivo)"),
        kg_por_semana: z.number().min(0.05).max(2).optional(),
      }),
      execute: async (p) => guard.check(p) ?? card(calcWeightProjection(p)),
    }),

    calcular_por_kilo: tool({
      description: "Requerimientos rápidos por kilo de peso: energía (kcal/kg), proteína (g/kg) y agua (ml/kg; 30–35 si no se indica).",
      inputSchema: z.object({
        peso_kg: peso, kcal_por_kg: z.number().min(5).max(80).optional(), proteina_g_por_kg: z.number().min(0.3).max(4).optional(), ml_agua_por_kg: z.number().min(15).max(60).optional(),
      }),
      execute: async (p) => guard.check(p) ?? card(calcPerKg(p)),
    }),

    calcular_fuerza_maxima: tool({
      description: "Estima la repetición máxima (1RM) con Epley y Brzycki y las cargas al 60–90 %.",
      inputSchema: z.object({ carga_kg: z.number().min(1).max(600), repeticiones: z.number().int().min(1).max(20) }),
      execute: async (p) => guard.check(p) ?? card(calcStrength(p)),
    }),

    calcular_operacion: tool({
      description: "Calculadora exacta para cualquier operación aritmética que no cubra otra herramienta (sumas, promedios, porcentajes, reglas de tres, conversiones). Escribe la expresión solo con números y + - * / ^ ( ) y las funciones min, max, abs, raiz, redondear. Todos los números deben venir de la conversación o de otra herramienta, salvo constantes de conversión.",
      inputSchema: z.object({ descripcion: z.string().max(120).describe("Qué se está calculando"), expresion: z.string().min(1).max(200) }),
      execute: async (p) => card(calcExpression(p)),
    }),

    buscar_alimento: tool({
      description: "Busca alimentos en el catálogo del consultorio (SMAE y propios) por nombre: porción, energía, macronutrientes, fibra, sodio y grupo de equivalentes. Úsala en vez de citar valores de memoria.",
      inputSchema: z.object({ nombre: z.string().min(2).max(60) }),
      execute: async ({ nombre }) => {
        const q = nombre.replace(/[%_,()\\]/g, " ").trim();
        const { data } = await supabase.from("foods").select("name, portion, portion_g, kcal, protein_g, fat_g, carbs_g, fiber_g, sodium_mg, group_code").ilike("name", `%${q}%`).order("name").limit(8);
        if (!data?.length) return { error: `No hay alimentos que coincidan con "${nombre}" en el catálogo. Dilo así; no inventes su aporte.` };
        return card({
          titulo: `Alimentos · "${nombre}"`, datos: ["Aporte por porción del catálogo"],
          resultados: data.map((f) => ({
            etiqueta: `${f.name} · ${f.portion}${f.portion_g ? ` (${Number(f.portion_g)} g)` : ""}`,
            valor: `${Math.round(Number(f.kcal))} kcal · P ${Number(f.protein_g)} · L ${Number(f.fat_g)} · HC ${Number(f.carbs_g)} g`,
            nota: [f.group_code ? `Grupo ${f.group_code}` : "", f.fiber_g != null ? `fibra ${Number(f.fiber_g)} g` : "", f.sodium_mg != null ? `sodio ${Number(f.sodium_mg)} mg` : ""].filter(Boolean).join(" · ") || undefined,
          })),
        });
      },
    }),

    buscar_recetas: tool({
      description: "Busca recetas del recetario del consultorio por nombre, tiempo de comida, condición clínica y energía máxima. Devuelve nombre, energía, macronutrientes y etiquetas. Úsala para proponer menús con recetas reales en lugar de inventarlas.",
      inputSchema: z.object({
        texto: z.string().max(60).optional(), tiempo: z.enum(["desayuno", "colacion", "comida", "cena"]).optional(),
        condicion: z.enum(["normal", "diabetes", "hipertension", "renal", "dislipidemia", "celiaquia", "sii", "embarazo", "vegetariana", "alta_proteina"]).optional(),
        kcal_max: z.number().min(50).max(2000).optional(),
      }),
      execute: async (p) => {
        // Palabras genéricas ("cena", "receta", "diabetes") no son parte del nombre del platillo
        const texto = (p.texto ?? "").replace(/[%_,()\\]/g, " ").trim();
        const generic = /^(recetas?|platillos?|comidas?|cenas?|desayunos?|colaci[oó]n(es)?|snacks?|opciones|men[uú]s?|diabetes|saludables?|ligeras?|bajas? en .*)$/i.test(texto);
        const run = async (withText: boolean) => {
          let q = supabase.from("recipes").select("name, meal_time, tags, kcal, protein_g, fat_g, carbs_g").order("kcal", { ascending: false }).limit(10);
          if (withText) q = q.ilike("name", `%${texto}%`);
          if (p.tiempo) q = q.eq("meal_time", p.tiempo);
          if (p.condicion) q = q.contains("tags", [p.condicion]);
          if (p.kcal_max) q = q.lte("kcal", p.kcal_max);
          return (await q).data ?? [];
        };
        let data = await run(!!texto && !generic);
        if (!data.length && texto && !generic) data = await run(false);
        if (!data?.length) return { error: "No hay recetas con esos criterios en el recetario. Dilo así y sugiere ampliar la búsqueda; no inventes recetas como si estuvieran en el catálogo." };
        return card({
          titulo: "Recetas del recetario", datos: [p.tiempo, p.condicion, p.kcal_max ? `≤ ${p.kcal_max} kcal` : ""].filter(Boolean) as string[],
          resultados: data.map((r) => ({ etiqueta: `${r.name} · ${r.meal_time}`, valor: `${Math.round(Number(r.kcal ?? 0))} kcal · P ${Number(r.protein_g ?? 0)} · L ${Number(r.fat_g ?? 0)} · HC ${Number(r.carbs_g ?? 0)} g`, nota: (r.tags as string[]).join(", ") || undefined })),
        });
      },
    }),

    // ---- Registro de fórmulas del manual (las mismas de la calculadora y de la Evaluación completa)
    listar_formulas: tool({
      description: `Busca en el registro de fórmulas clínicas del manual (${REGISTRY.length} fórmulas: peso teórico, % de peso, talla estimada, complexión, % de grasa, masa muscular, índices del brazo y percentiles de Frisancho, ICC, ICE, MUST, NRI, INP, PINI, bioquímicos, GET IOM, Ireton-Jones…). Devuelve id, datos que pide y fuente. Úsala antes de calcular_formula si no sabes el id.`,
      inputSchema: z.object({ buscar: z.string().max(80).optional().describe("Texto a buscar (p. ej. 'grasa', 'Frisancho', 'talla rodilla')"), categoria: z.enum(Object.keys(CATEGORY_LABEL) as [Category, ...Category[]]).optional() }),
      execute: async ({ buscar, categoria }) => {
        const q = (buscar ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
        const found = REGISTRY.filter((d) => (!categoria || d.category === categoria) && (!q || `${d.id} ${d.label} ${d.source}`.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").includes(q))).slice(0, 25);
        return { formulas: found.map((d) => ({ id: d.id, nombre: d.label, datos: d.inputs, opcionales: d.optional ?? [], fuente: d.source })), claves_de_datos: Object.fromEntries(Object.entries(INPUTS).map(([k, d]) => [k, `${d.label}${d.unit ? ` (${d.unit})` : ""}${d.options ? `: ${d.options.map((o) => `${o.value}=${o.label}`).join(", ")}` : ""}`])) };
      },
    }),

    calcular_formula: tool({
      description: "Calcula cualquier fórmula del registro por su id (ver listar_formulas) con los datos dados. Sexo: 'M' o 'F'. Pliegues en mm, perímetros en cm, peso en kg, talla en cm, albúmina en g/dL. Las opciones se pasan con su valor (p. ej. periodo '3m', actividad_iom 'activa').",
      inputSchema: z.object({ id: z.string().max(60), datos: z.record(z.string(), z.union([z.number(), z.string()])) }),
      execute: async ({ id, datos }) => {
        const def = FORMULA_BY_ID[id];
        if (!def) return { error: `No existe la fórmula "${id}". Usa listar_formulas.` };
        const numeric = Object.fromEntries(Object.entries(datos).filter(([k, v]) => typeof v === "number" && !INPUTS[k as InputKey]?.options));
        const bad = guard.check(numeric);
        if (bad) return bad;
        const res = runFormula(id, datos as Values);
        if (res.missing) return { error: `Faltan datos para ${def.label}: ${res.missing.map((k) => INPUTS[k].label).join(", ")}. Pídelos.` };
        if (!res.result) return { error: res.error ?? "No se pudo calcular." };
        return card(registryCard(def, res.result, datos as Values));
      },
    }),

    calcular_soporte_nutricional: tool({
      description: "Calcula nutrición enteral (polimérica, oligomérica, monomérica o especializada) o parenteral: volumen, velocidad, progresión, agua libre, módulo proteico, VIG, osmolaridad y alertas de seguridad. Es propuesta de cálculo; la orden se guarda en la pestaña Soporte nutricional del paciente.",
      inputSchema: z.object({
        via: z.enum(["enteral", "parenteral"]), peso_kg: peso,
        kcal_kg: z.number().min(10).max(45).default(25), proteina_g_kg: z.number().min(0.5).max(3).default(1.3), liquidos_ml_kg: z.number().min(15).max(50).default(30),
        formula: z.enum(Object.keys(ENTERAL_TYPES) as [EnteralType, ...EnteralType[]]).optional().describe("Tipo de fórmula enteral"),
        metodo: z.enum(["continua", "intermitente", "bolo"]).optional(), horas: z.number().min(1).max(24).optional(), tomas: z.number().int().min(1).max(12).optional(),
        acceso: z.enum(["sng", "sny", "gastrostomia", "yeyunostomia", "oral", "cvc", "picc", "periferica"]).optional(),
      }),
      execute: async (p) => {
        const bad = guard.check({ peso_kg: p.peso_kg });
        if (bad) return bad;
        const goals = suggestGoals(p.peso_kg, { kcalPerKg: p.kcal_kg, proteinPerKg: p.proteina_g_kg, fluidPerKg: p.liquidos_ml_kg });
        const datos = [`Peso: ${p.peso_kg} kg`, `Meta: ${goals.kcal} kcal · ${goals.protein_g} g proteína · ${goals.fluid_ml} mL`];
        if (p.via === "enteral") {
          const type = p.formula ?? "polimerica_estandar";
          const e = enteral({ weightKg: p.peso_kg, goals, type, method: p.metodo ?? "continua", hours: p.horas, feeds: p.tomas, access: (["sng", "sny", "gastrostomia", "yeyunostomia", "oral"].includes(p.acceso ?? "") ? p.acceso : undefined) as EnteralInput["access"] });
          return card({
            titulo: `Nutrición enteral · ${ENTERAL_TYPES[type].label}`, datos: [...datos, `Fórmula: ${e.kcalPerMl} kcal/mL, ${e.proteinGPerL} g proteína/L`],
            formula: ["Volumen = kcal meta ÷ kcal/mL; velocidad = volumen ÷ horas; agua libre = volumen × fracción de agua", "ASPEN/ESPEN"],
            resultados: [
              { etiqueta: "Volumen total", valor: `${e.volume_ml} mL/día` },
              e.rate_ml_h != null ? { etiqueta: "Velocidad meta", valor: `${e.rate_ml_h} mL/h` } : { etiqueta: "Por toma", valor: `${e.per_feed_ml} mL` },
              ...(e.steps.length > 1 ? [{ etiqueta: "Progresión", valor: e.steps.map((s) => s.rate).join(" → ") + " mL/h" }] : []),
              { etiqueta: "Aporte", valor: `${e.kcal} kcal · ${e.protein_g} g proteína` },
              { etiqueta: "Agua extra (lavados)", valor: `${e.flush_ml} mL/día` },
              ...(e.protein_gap_g > 0 ? [{ etiqueta: "Módulo proteico", valor: `${e.protein_gap_g} g/día` }] : []),
            ],
            avisos: [...e.alerts.map((a) => a.text), "Propuesta de cálculo: valídala con el equipo médico tratante."],
          });
        }
        const v = parenteralFromGoals(goals);
        const pn = parenteral({ weightKg: p.peso_kg, hours: p.horas ?? 24, access: (["cvc", "picc", "periferica"].includes(p.acceso ?? "") ? p.acceso : "cvc") as ParenteralInput["access"], ...v });
        return card({
          titulo: "Nutrición parenteral", datos,
          formula: ["Dextrosa 3.4 kcal/g · aminoácidos 4 kcal/g · lípidos 20 % 2 kcal/mL; VIG = g dextrosa × 1000 ÷ kg ÷ min", "ASPEN/ESPEN"],
          resultados: [
            { etiqueta: "Dextrosa 50 %", valor: `${v.dextrose.ml} mL (${pn.dextrose_g} g)` },
            { etiqueta: "Aminoácidos 10 %", valor: `${v.aminoacids.ml} mL (${pn.aminoacids_g} g)` },
            { etiqueta: "Lípidos 20 %", valor: `${v.lipids.ml} mL (${pn.lipids_g} g)` },
            { etiqueta: "Volumen · velocidad", valor: `${pn.volume_ml} mL · ${pn.rate_ml_h} mL/h` },
            { etiqueta: "Energía", valor: `${pn.kcal} kcal (${pn.kcal_per_kg} kcal/kg)` },
            { etiqueta: "VIG", valor: `${pn.gir} mg/kg/min`, estado: pn.gir > 5 ? "alto" : pn.gir > 4 ? "limite" : "normal" },
            { etiqueta: "Osmolaridad", valor: `${pn.osmolarity} mOsm/L`, estado: pn.osmolarity > 900 ? "alto" : "normal" },
            { etiqueta: "kcal no proteicas / g N", valor: `${pn.npc_n_ratio}:1` },
          ],
          avisos: [...pn.alerts.map((a) => a.text), "Agrega electrolitos, vitaminas y oligoelementos según el caso. Propuesta de cálculo: valídala con el equipo médico tratante."],
        });
      },
    }),

    evaluacion_completa: tool({
      description: "Corre TODAS las fórmulas del registro que se pueden calcular con el expediente del paciente (última medición, perfil, peso habitual, laboratorios) y devuelve los resultados con su interpretación. Úsala para 'evalúa a X', para sugerir mejoras al plan o antes de proponer un plan.",
      inputSchema: z.object({ paciente: z.string().min(2).max(80), actividad: z.enum(["sedentaria", "poco", "activa", "muy"]).optional().describe("Nivel de actividad para el GET del IOM") }),
      execute: async ({ paciente, actividad }) => {
        const found = await resolvePatient(paciente);
        if ("error" in found) return found;
        const [{ data: p }, { data: an }, { data: lab }] = await Promise.all([
          supabase.from("patients").select("sex, birth_date, lifestyle").eq("id", found.id).maybeSingle(),
          supabase.from("anthropometry").select("measured_at, weight_kg, height_cm, circumferences, skinfolds, diameters, bia, lengths").eq("patient_id", found.id).order("measured_at", { ascending: false }).order("created_at", { ascending: false }).limit(12),
          supabase.from("lab_results").select("values").eq("patient_id", found.id).order("taken_on", { ascending: false }).limit(1).maybeSingle(),
        ]);
        if (!p) return { error: "No encontré al paciente." };
        if (!an?.length) return { error: "El paciente no tiene mediciones: pide peso y talla o usa guardar_medicion." };
        const history = an.filter((x) => x.weight_kg).map((x) => ({ date: x.measured_at as string, kg: Number(x.weight_kg) }));
        const { values } = patientValues(p as never, an[0] as never, history, (lab?.values as Record<string, number>) ?? null);
        if (actividad) values.actividad_iom = actividad;
        const results = evaluateAll(values);
        return card({
          titulo: `Evaluación completa · ${found.id === current?.id ? "paciente en consulta" : await patientName(found.id)}`,
          datos: [`Medición del ${an[0].measured_at}`, `${results.length} fórmulas calculadas`],
          resultados: results.map(({ def, result }) => ({ etiqueta: def.label, valor: result.display ?? `${result.value} ${result.unit}`.trim(), nota: result.interpretation, estado: result.tone })),
          avisos: ["Interpretaciones orientativas: Frisancho aplica de 18 a 59.9 años."],
        });
      },
    }),

    evolucion_paciente: tool({
      description: "Evolución de un paciente: mediciones en consulta (peso, IMC, % de grasa, cintura), registros en casa, cambio total y ritmo semanal, apego de los últimos 14 días (comidas marcadas como hechas) y distancia a su peso meta. Acepta el nombre del paciente.",
      inputSchema: z.object({ paciente: z.string().min(2).max(80).describe("Nombre del paciente (o su id)") }),
      execute: async ({ paciente }) => {
        const found = await resolvePatient(paciente);
        if ("error" in found) return found;
        const id = found.id;
        return give(await evolutionCard(supabase, id, id === current?.id));
      },
    }),

    comparar_valores: tool({
      description: "Resta y compara dos cifras ya conocidas (p. ej. energía del plan contra el GET, peso actual contra peso meta). Úsala en lugar de restar o sacar porcentajes por tu cuenta.",
      inputSchema: z.object({
        etiqueta_a: z.string().max(60), valor_a: z.number(), etiqueta_b: z.string().max(60), valor_b: z.number(), unidad: z.string().max(12),
      }),
      execute: async (p) => {
        const bad = guard.check({ [p.etiqueta_a]: p.valor_a, [p.etiqueta_b]: p.valor_b });
        if (bad) return bad;
        const diff = Math.round((p.valor_a - p.valor_b) * 10) / 10;
        const pct = p.valor_b ? Math.round((p.valor_a / p.valor_b) * 1000) / 10 : null;
        return card({
          titulo: "Comparación", datos: [`${p.etiqueta_a}: ${p.valor_a} ${p.unidad}`, `${p.etiqueta_b}: ${p.valor_b} ${p.unidad}`],
          formula: ["diferencia = A − B · proporción = A ÷ B × 100"],
          resultados: [
            { etiqueta: `${p.etiqueta_a} − ${p.etiqueta_b}`, valor: `${diff > 0 ? "+" : ""}${diff} ${p.unidad}` },
            ...(pct != null ? [{ etiqueta: `${p.etiqueta_a} respecto a ${p.etiqueta_b}`, valor: `${pct} %` }] : []),
          ],
        });
      },
    }),

    buscar_paciente: tool({
      description: "Lista pacientes del consultorio cuyo nombre coincide. Solo hace falta cuando el nombre es ambiguo o se pide una lista: consultar_paciente y evolucion_paciente ya aceptan el nombre directamente.",
      inputSchema: z.object({ nombre: z.string().min(2).max(60) }),
      execute: async ({ nombre }) => {
        const q = nombre.replace(/[%_,()\\]/g, " ").trim();
        const { data } = await supabase.from("patients").select("id, full_name, birth_date, sex").eq("active", true).ilike("full_name", `%${q}%`).order("full_name").limit(6);
        guard.add(JSON.stringify(data ?? []));
        return {
          encontrados: (data ?? []).map((p) => ({
            paciente_id: p.id as string, nombre: p.full_name as string,
            edad: p.birth_date ? ageFromBirthDate(p.birth_date) : null, sexo: p.sex === "M" ? "hombre" : p.sex === "F" ? "mujer" : null,
          })),
        };
      },
    }),

    consultar_paciente: tool({
      description: "Lee los datos de un paciente para calcular con ellos: edad, sexo, objetivo, condiciones, alergias, última antropometría (peso, talla, circunferencias, pliegues, resultados), plan activo, últimos laboratorios y progreso reciente. No modifica nada.",
      inputSchema: z.object({ paciente: z.string().min(2).max(80).describe("Nombre del paciente (o su id)") }),
      execute: async ({ paciente }) => {
        const found = await resolvePatient(paciente);
        if ("error" in found) return found;
        const id = found.id;
        return give(await patientCard(supabase, id, id === current?.id));
      },
    }),


    // ---- Agente: acciones sobre el expediente. Cada una devuelve una tarjeta con «Confirmar»; nada se guarda aquí.
    agendar_cita: tool({
      description: "AGENTE. Prepara una cita para un paciente (queda confirmada al pulsar «Confirmar»). Usa la fecha y hora que dijo el nutriólogo; si no la dio, pregúntala. Revisa antes los horarios libres con ver_horarios_libres si el nutriólogo pide 'el próximo hueco'.",
      inputSchema: z.object({
        paciente: z.string().min(2).max(80).describe("Nombre o id del paciente; 'actual' en el copiloto"),
        fecha_hora: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).describe("Hora local del consultorio, formato AAAA-MM-DDTHH:mm"),
        minutos: z.number().int().min(15).max(240).optional().describe("Duración; 60 si no se dice"),
        motivo: z.string().max(200).optional(),
      }),
      execute: async (p) => {
        const found = await resolvePatient(p.paciente);
        if ("error" in found) return found;
        const start = new Date(localToISO(p.fecha_hora));
        if (!Number.isFinite(start.getTime()) || start < new Date()) return { error: "Esa fecha ya pasó o no es válida. Pide otra." };
        const minutos = p.minutos ?? 60;
        const { data: busy } = await supabase.rpc("busy_slots", { p_from: start.toISOString(), p_to: new Date(start.getTime() + minutos * 60e3).toISOString() });
        const when = new Intl.DateTimeFormat("es-MX", { timeZone: CLINIC_TZ, dateStyle: "full", timeStyle: "short" }).format(start);
        return card({
          titulo: "Agendar cita", datos: [await patientName(found.id)], resultados: [{ etiqueta: "Fecha", valor: when }, { etiqueta: "Duración", valor: `${minutos} min` }, ...(p.motivo ? [{ etiqueta: "Motivo", valor: p.motivo }] : [])],
          avisos: busy?.length ? ["Ese horario se empalma con otra cita: elige otro antes de confirmar."] : ["Al confirmar se le avisa al paciente en su teléfono."],
          accion: { tipo: "cita", paciente: found.id, inicio: p.fecha_hora, minutos, motivo: p.motivo },
        });
      },
    }),

    ver_horarios_libres: tool({
      description: "AGENTE. Lista los próximos horarios libres de la agenda (según el horario de atención y las citas ocupadas). Úsalo antes de agendar_cita cuando el nutriólogo pida 'el próximo espacio' o 'qué tengo libre'.",
      inputSchema: z.object({ dias: z.number().int().min(1).max(30).optional().describe("Cuántos días hacia adelante (14 por defecto)") }),
      execute: async ({ dias }) => {
        const days = dias ?? 14;
        const [{ data: avail }, { data: busy }] = await Promise.all([
          supabase.from("availability").select("weekday, start_time, end_time, slot_minutes"),
          supabase.rpc("busy_slots", { p_from: new Date().toISOString(), p_to: new Date(Date.now() + days * 864e5).toISOString() }),
        ]);
        if (!avail?.length) return { error: "No hay horario de atención configurado en Agenda. Dile al nutriólogo que lo registre." };
        const slots = freeSlots(avail as Availability[], busy ?? [], days).slice(0, 12);
        const fmt = (iso: string) => new Intl.DateTimeFormat("es-MX", { timeZone: CLINIC_TZ, weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
        return card({
          titulo: "Horarios libres", datos: [`Próximos ${days} días`],
          resultados: slots.length ? slots.map((s) => ({ etiqueta: fmt(s.start), valor: isoToLocal(new Date(s.start)) })) : [{ etiqueta: "Sin horarios libres", valor: "—" }],
        });
      },
    }),

    crear_tarea: tool({
      description: "AGENTE. Prepara una tarea o un hábito para el paciente (se ve en su portal). Hábito = se repite cada día o cada semana (p. ej. 'tomar 2 L de agua', 'caminar 20 min'); tarea = una sola vez (p. ej. 'enviar sus laboratorios').",
      inputSchema: z.object({
        paciente: z.string().min(2).max(80), titulo: z.string().min(2).max(200), detalle: z.string().max(600).optional(),
        repeticion: z.enum(["diaria", "semanal"]).optional().describe("Solo para hábitos"), fecha_limite: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      }),
      execute: async (p) => {
        const found = await resolvePatient(p.paciente);
        if ("error" in found) return found;
        return card({
          titulo: p.repeticion ? "Nuevo hábito" : "Nueva tarea", datos: [await patientName(found.id)],
          resultados: [{ etiqueta: p.titulo, valor: p.repeticion ? (p.repeticion === "diaria" ? "cada día" : "cada semana") : p.fecha_limite ? `para el ${p.fecha_limite}` : "una vez", nota: p.detalle }],
          avisos: ["Al confirmar, el paciente la ve en su portal y recibe un aviso."],
          accion: { tipo: "tarea", paciente: found.id, titulo: p.titulo, detalle: p.detalle, repeticion: p.repeticion, fecha: p.fecha_limite },
        });
      },
    }),

    indicar_suplemento: tool({
      description: "AGENTE. Prepara la indicación de un suplemento del catálogo para el paciente, con dosis y horario que diga el nutriólogo. Busca el suplemento por nombre. Muestra contraindicaciones si las hay.",
      inputSchema: z.object({ paciente: z.string().min(2).max(80), suplemento: z.string().min(2).max(80), dosis: z.string().max(200).optional(), horario: z.string().max(200).optional(), notas: z.string().max(300).optional() }),
      execute: async (p) => {
        const found = await resolvePatient(p.paciente);
        if ("error" in found) return found;
        const q = p.suplemento.replace(/[%_,()\\]/g, " ").trim();
        const { data } = await supabase.from("supplements").select("id, name, typical_dose, contraindications").ilike("name", `%${q}%`).limit(5);
        if (!data?.length) return { error: `No hay "${q}" en el catálogo de suplementos. Pide el nombre exacto o que lo agregue en Suplementos.` };
        if (data.length > 1 && !data.some((s) => s.name.toLowerCase() === q.toLowerCase())) return { error: `Hay varios: ${data.map((s) => s.name).join(", ")}. Pregunta cuál.` };
        const s = data.find((x) => x.name.toLowerCase() === q.toLowerCase()) ?? data[0];
        return card({
          titulo: `Indicar ${s.name}`, datos: [await patientName(found.id)],
          resultados: [{ etiqueta: "Dosis", valor: p.dosis ?? s.typical_dose ?? "—", nota: p.dosis ? undefined : "dosis típica del catálogo" }, ...(p.horario ? [{ etiqueta: "Horario", valor: p.horario }] : [])],
          avisos: s.contraindications ? [`Contraindicaciones: ${s.contraindications}`] : [],
          accion: { tipo: "suplemento", paciente: found.id, suplemento_id: s.id, dosis: p.dosis ?? s.typical_dose ?? undefined, horario: p.horario, notas: p.notas },
        });
      },
    }),

    asignar_rutina: tool({
      description: "AGENTE. Prepara la asignación de una rutina del catálogo (por nombre) o de una actividad física libre, con su frecuencia.",
      inputSchema: z.object({ paciente: z.string().min(2).max(80), rutina: z.string().max(80).optional(), actividad: z.string().max(300).optional().describe("Si no es una rutina del catálogo"), frecuencia: z.string().max(200).optional(), notas: z.string().max(300).optional() }),
      execute: async (p) => {
        const found = await resolvePatient(p.paciente);
        if ("error" in found) return found;
        if (!p.rutina && !p.actividad) return { error: "Indica la rutina del catálogo o describe la actividad." };
        let routine: { id: string; name: string } | undefined;
        if (p.rutina) {
          const q = p.rutina.replace(/[%_,()\\]/g, " ").trim();
          const { data } = await supabase.from("routines").select("id, name").ilike("name", `%${q}%`).limit(5);
          if (!data?.length) return { error: `No hay una rutina "${q}" en el catálogo. Pide el nombre o descríbela como actividad.` };
          if (data.length > 1) return { error: `Hay varias rutinas: ${data.map((r) => r.name).join(", ")}. Pregunta cuál.` };
          routine = data[0];
        }
        return card({
          titulo: `Asignar ${routine?.name ?? "actividad física"}`, datos: [await patientName(found.id)],
          resultados: [...(p.actividad ? [{ etiqueta: "Actividad", valor: p.actividad }] : []), ...(p.frecuencia ? [{ etiqueta: "Frecuencia", valor: p.frecuencia }] : [])],
          accion: { tipo: "rutina", paciente: found.id, rutina_id: routine?.id, actividad: p.actividad, frecuencia: p.frecuencia, notas: p.notas },
        });
      },
    }),

    guardar_medicion: tool({
      description: "AGENTE. Prepara el registro de una medición antropométrica que el nutriólogo dictó (peso, talla, circunferencias en cm, pliegues en mm). Al confirmar se guarda y se calculan solos IMC, ICC, ICE, % de grasa, etc. Usa solo cifras dichas por el nutriólogo.",
      inputSchema: z.object({
        paciente: z.string().min(2).max(80), fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Hoy si no se dice"),
        peso_kg: peso.optional(), talla_cm: talla.optional(),
        circunferencias: z.record(z.enum(["cintura", "cadera", "brazo", "brazo_contraido", "muslo_superior", "muslo", "pantorrilla", "cuello", "muneca"]), z.number().min(5).max(250)).optional(),
        pliegues: z.record(z.enum(["triceps", "biceps", "subescapular", "suprailiaco", "supraespinal", "abdominal", "muslo", "pecho", "axilar", "pantorrilla"]), mm).optional(),
        notas: z.string().max(300).optional(),
      }),
      execute: async (p) => {
        const found = await resolvePatient(p.paciente);
        if ("error" in found) return found;
        const bad = guard.check({ peso_kg: p.peso_kg, talla_cm: p.talla_cm, ...p.circunferencias, ...p.pliegues });
        if (bad) return bad;
        if (!p.peso_kg && !p.talla_cm) return { error: "Para registrar la medición hace falta al menos el peso o la talla." };
        const rows = [
          ...(p.peso_kg ? [{ etiqueta: "Peso", valor: `${p.peso_kg} kg` }] : []), ...(p.talla_cm ? [{ etiqueta: "Talla", valor: `${p.talla_cm} cm` }] : []),
          ...Object.entries(p.circunferencias ?? {}).map(([k, v]) => ({ etiqueta: `Circunferencia ${k}`, valor: `${v} cm` })),
          ...Object.entries(p.pliegues ?? {}).map(([k, v]) => ({ etiqueta: `Pliegue ${k}`, valor: `${v} mm` })),
        ];
        const fecha = p.fecha ?? todayLocal();
        return card({
          titulo: "Registrar medición", datos: [await patientName(found.id), fecha], resultados: rows,
          avisos: ["Al confirmar se guardan en Antropometría y se calculan los indicadores."],
          accion: { tipo: "medicion", paciente: found.id, fecha, peso_kg: p.peso_kg, talla_cm: p.talla_cm, circunferencias: p.circunferencias, pliegues: p.pliegues, notas: p.notas },
        });
      },
    }),

    capturar_laboratorio: tool({
      description: `AGENTE. Prepara la captura de resultados de laboratorio dictados por el nutriólogo. Claves válidas: ${LABS.map((l) => `${l.key} (${l.label}, ${l.unit})`).join("; ")}.`,
      inputSchema: z.object({
        paciente: z.string().min(2).max(80), fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Fecha de la muestra"),
        valores: z.record(z.enum(LABS.map((l) => l.key) as [string, ...string[]]), z.number().min(0).max(100000)), notas: z.string().max(300).optional(),
      }),
      execute: async (p) => {
        const found = await resolvePatient(p.paciente);
        if ("error" in found) return found;
        const bad = guard.check(p.valores);
        if (bad) return bad;
        const res = calcLabs(p.valores);
        return card({ ...res, titulo: "Capturar laboratorios", datos: [await patientName(found.id), `Muestra del ${p.fecha}`], avisos: [...(res.avisos ?? []), "Al confirmar se guardan en Laboratorios."], accion: { tipo: "laboratorio", paciente: found.id, fecha: p.fecha, valores: p.valores, notas: p.notas } });
      },
    }),

    // ---- Copiloto de consulta: borradores que el nutriólogo aplica con un botón (nada se guarda desde aquí)
    ...(current ? {
      proponer_plan: tool({
        description: "COPILOTO. Arma el borrador de un plan de alimentación para el paciente en consulta: energía, macronutrientes y equivalentes repartidos por tiempo de comida. Usa la energía y los gramos EXACTOS que devolvieron calcular_gasto_energetico y distribuir_macronutrientes. No guarda nada: el nutriólogo lo aplica con un botón y lo afina en el estudio.",
        inputSchema: z.object({
          kcal: z.number().min(500).max(8000), proteina_g: z.number().min(0).max(600), lipidos_g: z.number().min(0).max(500), hidratos_g: z.number().min(0).max(1200),
          nombre: z.string().max(80).optional().describe("Nombre del plan, p. ej. 'Plan hipocalórico'"),
          tiempos: z.array(z.object({ nombre: z.string().min(1).max(40), porcentaje: z.number().min(0).max(100) })).min(1).max(8).optional().describe("Tiempos de comida con su % de energía (suman 100). Si se omite: desayuno 25, colación 10, comida 40, cena 25"),
          recomendaciones: z.string().max(1500).optional().describe("Recomendaciones generales para el paciente, en lenguaje sencillo"),
        }),
        execute: async (p) => {
          const bad = guard.check({ kcal: p.kcal, "proteína (g)": p.proteina_g, "lípidos (g)": p.lipidos_g, "hidratos (g)": p.hidratos_g });
          if (bad) return { error: `${bad.error} La energía sale de calcular_gasto_energetico y los gramos de distribuir_macronutrientes.` };
          const tiempos = p.tiempos ?? mealDistributionPresets[1].meals.map((m) => ({ nombre: m.name, porcentaje: m.kcal_pct }));
          const sum = tiempos.reduce((a, m) => a + m.porcentaje, 0);
          if (Math.abs(sum - 100) > 0.5) return { error: `Los tiempos suman ${sum} %; deben sumar 100 %.` };
          const g = await groups();
          const base = calcEquivalents({ ...p, tiempos }, g);
          const split = splitEquivalentsByMeals(suggestDailyEquivalents(p.kcal, { protein_g: p.proteina_g, fat_g: p.lipidos_g, carbs_g: p.hidratos_g }, g), tiempos.map((m) => ({ kcal_pct: m.porcentaje })));
          const pct = (grams: number, f: number) => Math.round(((grams * f) / p.kcal) * 1000) / 10;
          const name = (p.nombre ?? "Plan de alimentación").trim() || "Plan de alimentación";
          return card({
            ...base, titulo: `Borrador de plan · ${name}`,
            texto: p.recomendaciones ? [{ titulo: "Recomendaciones", cuerpo: p.recomendaciones }] : undefined,
            avisos: ["Borrador: al aplicarlo se crea un plan sin activar; revisa la adecuación en el estudio antes de activarlo."],
            accion: {
              tipo: "plan",
              plan: {
                name, kcal_target: p.kcal,
                macros: { mode: "porcentaje", protein_g: p.proteina_g, fat_g: p.lipidos_g, carbs_g: p.hidratos_g, protein_pct: pct(p.proteina_g, 4), fat_pct: pct(p.lipidos_g, 9), carbs_pct: pct(p.hidratos_g, 4) },
                meals: tiempos.map((m, i) => ({ name: m.nombre, kcal_pct: m.porcentaje, equivalents: Object.fromEntries(Object.entries(split[i]).filter(([, v]) => v > 0)) })),
                recommendations: p.recomendaciones ?? null,
              },
            },
          });
        },
      }),

      redactar_nota: tool({
        description: "COPILOTO. Deja el borrador de la nota SOAP de esta consulta, con diagnósticos PES. Escribe solo lo que conste en la conversación o en el expediente: no inventes síntomas, hábitos ni cifras; si no tienes el subjetivo (lo que refiere el paciente), pídelo antes. No guarda nada: el nutriólogo crea la nota con un botón, la corrige y la firma.",
        inputSchema: z.object({
          motivo: z.string().max(300).optional().describe("Motivo de consulta"),
          subjetivo: z.string().min(3).max(3000), objetivo: z.string().min(3).max(3000), analisis: z.string().min(3).max(3000), plan: z.string().min(3).max(3000),
          diagnosticos_pes: z.array(z.object({
            dominio: z.enum(["ingestion", "clinico", "conductual"]), problema: z.string().min(2).max(300),
            etiologia: z.string().min(2).max(600).describe("relacionado con…"), signos: z.string().min(2).max(600).describe("evidenciado por…"),
          })).max(4).optional(),
        }),
        execute: async (p) => {
          // El modelo a veces repite los conectores que la app ya pone
          const strip = (v: string) => v.replace(/^(relacionad[oa] (con|a)|evidenciad[oa] por|manifestad[oa] por)\s*:?\s*/i, "").replace(/\.$/, "");
          const pes = (p.diagnosticos_pes ?? []).map((d) => ({ ...d, etiologia: strip(d.etiologia), signos: strip(d.signos) }));
          const loose = guard.unsupported([p.subjetivo, p.objetivo, p.analisis, p.plan, ...pes.map((d) => d.signos)].join("\n"));
          return card({
            titulo: "Borrador de nota SOAP", datos: p.motivo ? [p.motivo] : [], resultados: [],
            texto: [
              { titulo: "S · Subjetivo", cuerpo: p.subjetivo }, { titulo: "O · Objetivo", cuerpo: p.objetivo }, { titulo: "A · Análisis", cuerpo: p.analisis }, { titulo: "P · Plan", cuerpo: p.plan },
              ...pes.map((d, i) => ({ titulo: `PES ${i + 1}`, cuerpo: `${d.problema} relacionado con ${d.etiologia}, evidenciado por ${d.signos}.` })),
            ],
            avisos: [
              ...(loose.length ? [`Cifras que no encontré en el expediente ni en la conversación: ${loose.join(", ")}. Verifícalas.`] : []),
              "Borrador: la nota es tu responsabilidad profesional; revísala antes de firmar.",
            ],
            accion: { tipo: "nota", nota: { reason: p.motivo, subjective: p.subjetivo, objective: p.objetivo, assessment: p.analisis, plan: p.plan, pes: pes.map((d) => ({ domain: d.dominio, problem: d.problema, etiology: d.etiologia, signs: d.signos })) } },
          });
        },
      }),

      redactar_mensaje_paciente: tool({
        description: "COPILOTO. Deja el borrador del mensaje de cierre para el paciente: lo acordado hoy y los próximos pasos, en lenguaje sencillo, cálido y sin tecnicismos. No incluyas diagnósticos, notas clínicas ni interpretaciones de laboratorio. No envía nada: el nutriólogo lo edita y lo envía con un botón.",
        inputSchema: z.object({ mensaje: z.string().min(20).max(1500) }),
        execute: async ({ mensaje }) => card({
          titulo: "Borrador de mensaje para el paciente", datos: [], resultados: [],
          avisos: ["El paciente lo recibirá en Mensajes de su portal. Edítalo antes de enviarlo."],
          accion: { tipo: "mensaje", mensaje },
        }),
      }),
    } : {}),
  };
}

/** Tarjeta del chat para una fórmula del registro. */
function registryCard(def: FormulaDef, r: FormulaResult, datos: Values): CalcResult {
  return {
    titulo: def.label,
    datos: Object.entries(datos).map(([k, v]) => `${INPUTS[k as InputKey]?.label ?? k}: ${INPUTS[k as InputKey]?.options?.find((o) => o.value === String(v))?.label ?? v}${INPUTS[k as InputKey]?.unit && !INPUTS[k as InputKey]?.options ? ` ${INPUTS[k as InputKey]!.unit}` : ""}`),
    formula: [r.formula, def.source],
    resultados: [{ etiqueta: def.label, valor: r.display ?? `${r.value} ${r.unit}`.trim(), nota: r.interpretation, estado: r.tone }, ...(r.extra ?? []).map((e) => ({ etiqueta: e.label, valor: e.value }))],
    avisos: r.notes,
  };
}
