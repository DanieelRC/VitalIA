// Especialidades del nutriólogo: deciden qué medidas, fórmulas y secciones se muestran.
// Lo visible es la unión de las especialidades del consultorio y el perfil del paciente; sin especialidades
// elegidas (null) todo queda visible, como antes de existir esta opción.

export const SPECIALTY_KEYS = ["general", "deportiva", "clinica", "pediatria_materno"] as const;
export type Specialty = (typeof SPECIALTY_KEYS)[number];

export const SPECIALTY_LABEL: Record<Specialty, string> = {
  general: "General / control de peso",
  deportiva: "Deportiva",
  clinica: "Clínica / hospitalaria / soporte",
  pediatria_materno: "Pediatría / materno",
};
export const SPECIALTY_HINT: Record<Specialty, string> = {
  general: "Peso, talla, cintura, cadera y bioimpedancia; lo esencial para consulta de control.",
  deportiva: "Perfil ISAK completo (8 pliegues, perímetros, diámetros), tomas repetidas, somatotipo, Kerr y Z Phantom.",
  clinica: "Tamizajes (NRS-2002, GLIM, MUST), medidas indirectas en encamados y soporte enteral/parenteral.",
  pediatria_materno: "Circunferencia cefálica, Slaughter, ganancia de peso gestacional y requerimientos en embarazo y lactancia.",
};

export const isSpecialty = (v: unknown): v is Specialty => typeof v === "string" && (SPECIALTY_KEYS as readonly string[]).includes(v);

/** Grupos de medidas: prefijo del formulario → columna jsonb de `anthropometry`. */
export type Group = "c" | "s" | "d" | "l" | "b";
export const GROUP_COLUMN = { c: "circumferences", s: "skinfolds", d: "diameters", l: "lengths", b: "bia" } as const;
export const GROUP_TITLE: Record<Group, string> = {
  c: "Perímetros (cm)", s: "Pliegues cutáneos (mm)", d: "Diámetros óseos (cm · si los anotas en mm se convierten solos)",
  l: "Longitudes (cm)", b: "Bioimpedancia",
};

export type Measure = { group: Group; key: string; label: string; min: number; max: number; specialties: Specialty[] };
const ALL: Specialty[] = [...SPECIALTY_KEYS];
const m = (group: Group, key: string, label: string, min: number, max: number, specialties: Specialty[]): Measure => ({ group, key, label, min, max, specialties });

/** Catálogo de medidas. El orden es el del protocolo ISAK dentro de cada grupo. */
export const MEASURES: Measure[] = [
  m("c", "cabeza", "cefálico", 25, 70, ["deportiva", "pediatria_materno"]),
  m("c", "cuello", "cuello", 20, 70, ["clinica"]),
  m("c", "brazo", "brazo relajado", 10, 80, ALL),
  m("c", "brazo_contraido", "brazo flexionado y contraído", 10, 80, ["deportiva"]),
  m("c", "antebrazo", "antebrazo", 10, 60, ["deportiva"]),
  m("c", "muneca", "muñeca", 8, 30, ["general", "clinica"]),
  m("c", "torax", "tórax mesoesternal", 40, 200, ["deportiva"]),
  m("c", "cintura", "cintura", 30, 250, ALL),
  m("c", "cadera", "cadera (glúteo)", 30, 250, ["general", "deportiva", "clinica", "pediatria_materno"]),
  m("c", "muslo_superior", "muslo superior (1 cm bajo glúteo)", 20, 120, ["deportiva"]),
  m("c", "muslo", "muslo medio", 20, 120, ["deportiva"]),
  m("c", "pantorrilla", "pantorrilla", 15, 80, ["deportiva", "clinica"]),

  m("s", "triceps", "tríceps", 1, 80, ALL),
  m("s", "subescapular", "subescapular", 1, 80, ALL),
  m("s", "biceps", "bíceps", 1, 80, ["general", "deportiva"]),
  m("s", "suprailiaco", "cresta ilíaca (suprailíaco)", 1, 80, ["general", "deportiva"]),
  m("s", "supraespinal", "supraespinal", 1, 80, ["deportiva"]),
  m("s", "abdominal", "abdominal", 1, 80, ["deportiva"]),
  m("s", "muslo", "muslo frontal", 1, 80, ["deportiva"]),
  m("s", "pantorrilla", "pantorrilla medial", 1, 80, ["deportiva", "pediatria_materno"]),
  m("s", "pecho", "pectoral", 1, 80, []),
  m("s", "axilar", "axilar medio", 1, 80, []),

  m("d", "biacromial", "biacromial", 20, 60, ["deportiva"]),
  m("d", "torax_transverso", "tórax transverso", 15, 50, ["deportiva"]),
  m("d", "torax_ap", "tórax anteroposterior", 10, 40, ["deportiva"]),
  m("d", "biiliocrestal", "biiliocrestal", 15, 50, ["deportiva"]),
  m("d", "humero", "húmero (biepicondíleo)", 3, 12, ["deportiva"]),
  m("d", "codo", "codo (Frisancho)", 3, 12, ["clinica"]),
  m("d", "muneca", "muñeca (biestiloideo)", 3, 10, ["deportiva"]),
  m("d", "femur", "fémur (bicondíleo)", 5, 15, ["deportiva"]),

  m("l", "talla_sentado", "talla sentado", 40, 120, ["deportiva"]),
  m("l", "envergadura", "envergadura", 50, 250, ["deportiva"]),
  m("l", "altura_rodilla", "altura de rodilla", 20, 75, ["clinica"]),
  m("l", "hemienvergadura", "hemienvergadura", 30, 125, ["clinica"]),
  m("l", "rodilla_maleolo", "rodilla-maléolo externo", 20, 70, ["clinica"]),

  m("b", "grasa_pct", "% grasa", 2, 70, ["general", "deportiva", "clinica"]),
  m("b", "musculo_kg", "músculo (kg)", 5, 120, ["general", "deportiva", "clinica"]),
  m("b", "agua_pct", "% agua", 20, 80, ["general", "deportiva", "clinica"]),
  m("b", "visceral", "grasa visceral (nivel)", 1, 60, ["general", "clinica"]),
  m("b", "angulo_fase", "ángulo de fase (°)", 1, 15, ["clinica", "deportiva"]),
];

export const measureKeys = (group: Group) => MEASURES.filter((x) => x.group === group).map((x) => x.key);

/** Especialidades efectivas: las del consultorio + el perfil del paciente. null = todas. */
export function activeSpecialties(clinic: string[] | null | undefined, patientProfile?: string | null): Specialty[] | null {
  if (!clinic?.length) return null;
  const set = new Set(clinic.filter(isSpecialty));
  if (isSpecialty(patientProfile)) set.add(patientProfile);
  return set.size ? [...set] : null;
}

/** Medidas a mostrar: las de las especialidades activas más cualquiera que ya tenga datos. */
export function visibleMeasures(active: Specialty[] | null, filled: Set<string> = new Set(), showAll = false): Measure[] {
  if (!active || showAll) return MEASURES;
  return MEASURES.filter((x) => x.specialties.some((s) => active.includes(s)) || filled.has(`${x.group}.${x.key}`));
}

/** Tomas repetidas (ISAK) activas por defecto para deportiva. */
export const usesRepeatedTakes = (active: Specialty[] | null) => !!active?.includes("deportiva");

/** Fórmulas del registro que cada especialidad ve primero en la Evaluación completa y la calculadora. */
export const SUGGESTED_FORMULAS: Record<Specialty, string[]> = {
  general: ["imc", "peso_teorico_hamwi", "peso_ajustado", "icc", "ice", "cintura_riesgo", "grasa_durnin", "get_iom"],
  deportiva: ["somatotipo", "kerr_5c", "phantom_z", "grasa_yuhasz", "grasa_faulkner", "grasa_durnin", "suma_6_pliegues", "suma_8_pliegues", "masa_muscular_lee", "tasa_sudoracion", "hc_entrenamiento"],
  clinica: ["nrs_2002", "glim", "must", "irn", "realimentacion", "peso_chumlea", "talla_rodilla", "ireton_jones", "energia_aga", "tfg_ckd_epi"],
  pediatria_materno: ["zscore_imc_edad", "zscore_talla_edad", "zscore_peso_edad", "zscore_peso_talla", "zscore_pc_edad", "ganancia_gestacional", "energia_embarazo", "grasa_slaughter", "mna_sf", "imc"],
};

export function suggestedFormulaIds(active: Specialty[] | null): string[] {
  if (!active) return [];
  return [...new Set(active.flatMap((s) => SUGGESTED_FORMULAS[s]))];
}

/** Pestañas del expediente que dependen de la especialidad (las demás siempre se ven). */
export const SPECIALTY_TABS: Record<string, Specialty[]> = {
  soporte: ["clinica"],
  crecimiento: ["pediatria_materno"],
};
export const tabVisible = (tab: string, active: Specialty[] | null) =>
  !SPECIALTY_TABS[tab] || !active || SPECIALTY_TABS[tab].some((s) => active.includes(s));

// ---- Tomas repetidas ISAK ----

/** «12.1 12.4» o «12.1/12.4» → [12.1, 12.4]. Acepta coma decimal. */
export function parseTakes(raw: string): number[] {
  return raw.trim().split(/[\s/;|]+/).map((t) => Number(t.replace(",", "."))).filter((n) => Number.isFinite(n) && n > 0);
}

/** Valor final ISAK: media de 2 tomas, mediana de 3 o más. */
export function finalValue(takes: number[]): number | undefined {
  if (!takes.length) return undefined;
  if (takes.length === 1) return takes[0];
  const s = [...takes].sort((a, b) => a - b);
  const v = takes.length === 2 ? (s[0] + s[1]) / 2 : s[Math.floor(s.length / 2)];
  return Math.round(v * 100) / 100;
}

/**
 * Error técnico de medición relativo (%) entre las dos primeras tomas de varias medidas:
 * ETM = √(Σd² / 2n); ETM% = ETM / media × 100. ISAK acepta ≤ 5 % en pliegues y ≤ 1 % en el resto.
 */
export function technicalError(pairs: [number, number][]): { abs: number; pct: number } | null {
  if (!pairs.length) return null;
  const sd2 = pairs.reduce((a, [x, y]) => a + (x - y) ** 2, 0);
  const etm = Math.sqrt(sd2 / (2 * pairs.length));
  const mean = pairs.reduce((a, [x, y]) => a + (x + y) / 2, 0) / pairs.length;
  return { abs: Math.round(etm * 100) / 100, pct: Math.round((etm / mean) * 1000) / 10 };
}

/** ¿Hace falta una tercera toma? Diferencia > 5 % en pliegues o > 1 % en el resto. */
export function needsThirdTake(group: Group, takes: number[]): boolean {
  if (takes.length !== 2) return false;
  const [a, b] = takes, diff = Math.abs(a - b) / ((a + b) / 2);
  return diff > (group === "s" ? 0.05 : 0.01);
}

/** Datos que se capturan en la Evaluación completa (no viven en la antropometría) según la especialidad. */
export const SPECIALTY_EXTRA_INPUTS: Record<Specialty, string[]> = {
  general: [],
  deportiva: ["carga_entrenamiento", "peso_pre", "peso_post", "duracion_h", "liquido_ingerido", "orina"],
  clinica: ["nrs_estado", "nrs_severidad", "glim_perdida", "glim_musculo", "glim_ingesta", "glim_inflamacion", "dias_sin_ingesta", "electrolitos_bajos", "antecedentes_riesgo", "ventilador", "traumatismo", "quemadura", "edema", "amputacion"],
  pediatria_materno: ["peso_pregestacional", "semanas_gestacion", "etapa_materna", "get_base", "mna_ingesta", "mna_peso", "mna_movilidad", "mna_estres", "mna_neuro"],
};
export const extraInputsFor = (active: Specialty[] | null) =>
  [...new Set((active ?? SPECIALTY_KEYS).flatMap((s) => SPECIALTY_EXTRA_INPUTS[s]))];
