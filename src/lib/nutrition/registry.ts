// Registro único de fórmulas clínicas. Cada fórmula declara sus datos, su cálculo, la fórmula con los valores
// sustituidos, su interpretación y su fuente. Lo usan la calculadora, la «Evaluación completa» del expediente
// y el agente de IA, así que una fórmula nueva aparece en los tres lugares a la vez.
// Fuente de captura: Manual de fórmulas y tablas para la intervención nutriológica (caps. 8 y 9) y las fuentes
// originales que cita cada fórmula.
import type { Sex } from "./anthropometry";
import { fatByPercentile, frisanchoPercentile, muscleByPercentile, type FrisanchoKey } from "./frisancho";
import { SPECIALTY_FORMULAS } from "./specialty-formulas";

export type Tone = "bajo" | "normal" | "limite" | "alto";
export type Category = "peso" | "talla" | "composicion" | "brazo" | "distribucion" | "riesgo" | "bioquimicos" | "energia" | "deporte" | "materno";
export const CATEGORY_LABEL: Record<Category, string> = {
  peso: "Peso", talla: "Talla y superficie", composicion: "Composición corporal", brazo: "Brazo y pliegues (Frisancho)",
  distribucion: "Distribución de grasa", riesgo: "Riesgo de nutrición", bioquimicos: "Indicadores bioquímicos", energia: "Energía",
  deporte: "Deportiva (ISAK)", materno: "Pediatría y materno",
};

export type InputKey =
  | "sexo" | "edad" | "peso" | "talla" | "cintura" | "cadera" | "pb" | "pt" | "pse" | "pbi" | "psi" | "pspe" | "pantorrilla" | "muslo" | "muneca" | "codo"
  | "peso_teorico" | "peso_habitual" | "peso_anterior" | "periodo" | "complexion" | "amputacion" | "edema" | "largo_pierna" | "hemienvergadura" | "rodilla_maleolo"
  | "enfermedad_aguda" | "albumina" | "prealbumina" | "linfocitos" | "transferrina" | "ccth" | "pcr" | "agpa" | "reactividad" | "creatinina_orina" | "creatinina_esperada"
  | "actividad_iom" | "obesidad" | "creatinina" | "raza_afro" | "ventilador" | "traumatismo" | "quemadura" | "grasa_pct" | "amb_valor"
  // Deportiva (ISAK)
  | "pab" | "pmu" | "ppa" | "pb_contraido" | "antebrazo" | "torax_c" | "cefalico" | "biacromial" | "biiliocrestal" | "torax_t" | "torax_ap" | "humero" | "femur"
  | "talla_sentado" | "peso_pre" | "peso_post" | "duracion_h" | "liquido_ingerido" | "orina" | "carga_entrenamiento"
  // Clínica
  | "nrs_estado" | "nrs_severidad" | "glim_perdida" | "glim_musculo" | "glim_ingesta" | "glim_inflamacion" | "dias_sin_ingesta" | "electrolitos_bajos" | "antecedentes_riesgo"
  // Pediatría y materno
  | "edad_meses" | "peso_pregestacional" | "semanas_gestacion" | "etapa_materna" | "get_base" | "mna_ingesta" | "mna_peso" | "mna_movilidad" | "mna_estres" | "mna_neuro";

type Opt = { value: string; label: string };
export type InputDef = { label: string; unit?: string; min?: number; max?: number; step?: number; options?: Opt[] };

export const INPUTS: Record<InputKey, InputDef> = {
  sexo: { label: "Sexo", options: [{ value: "M", label: "Hombre" }, { value: "F", label: "Mujer" }] },
  edad: { label: "Edad", unit: "años", min: 0, max: 120 },
  peso: { label: "Peso actual", unit: "kg", min: 2, max: 400, step: 0.1 },
  talla: { label: "Talla", unit: "cm", min: 40, max: 250, step: 0.1 },
  cintura: { label: "Circunferencia de cintura", unit: "cm", min: 30, max: 250, step: 0.1 },
  cadera: { label: "Circunferencia de cadera", unit: "cm", min: 30, max: 250, step: 0.1 },
  pb: { label: "Perímetro del brazo", unit: "cm", min: 10, max: 80, step: 0.1 },
  pt: { label: "Pliegue tricipital", unit: "mm", min: 1, max: 80, step: 0.5 },
  pse: { label: "Pliegue subescapular", unit: "mm", min: 1, max: 80, step: 0.5 },
  pbi: { label: "Pliegue bicipital", unit: "mm", min: 1, max: 80, step: 0.5 },
  psi: { label: "Pliegue suprailiaco", unit: "mm", min: 1, max: 80, step: 0.5 },
  pspe: { label: "Pliegue supraespinal", unit: "mm", min: 1, max: 80, step: 0.5 },
  pantorrilla: { label: "Perímetro de pantorrilla", unit: "cm", min: 15, max: 80, step: 0.1 },
  muslo: { label: "Perímetro de muslo", unit: "cm", min: 20, max: 120, step: 0.1 },
  muneca: { label: "Perímetro de muñeca", unit: "cm", min: 8, max: 30, step: 0.1 },
  codo: { label: "Anchura de codo", unit: "mm", min: 40, max: 100, step: 1 },
  peso_teorico: { label: "Peso teórico", unit: "kg", min: 20, max: 200, step: 0.1 },
  peso_habitual: { label: "Peso habitual", unit: "kg", min: 2, max: 400, step: 0.1 },
  peso_anterior: { label: "Peso anterior", unit: "kg", min: 2, max: 400, step: 0.1 },
  periodo: { label: "Tiempo de la pérdida", options: [{ value: "1s", label: "1 semana" }, { value: "1m", label: "1 mes" }, { value: "3m", label: "3 meses" }, { value: "6m", label: "6 meses" }] },
  complexion: { label: "Complexión", options: [{ value: "0.9", label: "Pequeña" }, { value: "1", label: "Mediana" }, { value: "1.1", label: "Grande" }] },
  amputacion: { label: "Segmento amputado", options: [{ value: "0.7", label: "Mano" }, { value: "2.3", label: "Mano y antebrazo" }, { value: "5", label: "Brazo completo" }, { value: "1.5", label: "Pie" }, { value: "5.9", label: "Pie y pierna (debajo de rodilla)" }, { value: "16", label: "Pierna completa" }] },
  edema: { label: "Edema", options: [{ value: "1", label: "+ Tobillo (1 kg)" }, { value: "3.5", label: "++ Rodilla (3–4 kg)" }, { value: "5.5", label: "+++ Raíz de la pierna (5–6 kg)" }, { value: "11", label: "++++ Anasarca (10–12 kg)" }] },
  largo_pierna: { label: "Altura de rodilla (largo de pierna)", unit: "cm", min: 30, max: 75, step: 0.1 },
  hemienvergadura: { label: "Hemienvergadura", unit: "cm", min: 50, max: 110, step: 0.1 },
  rodilla_maleolo: { label: "Distancia rodilla-maléolo externo", unit: "cm", min: 30, max: 70, step: 0.1 },
  enfermedad_aguda: { label: "Enfermedad aguda con ayuno > 5 días", options: [{ value: "0", label: "No" }, { value: "2", label: "Sí" }] },
  albumina: { label: "Albúmina sérica", unit: "g/dL", min: 0.5, max: 7, step: 0.1 },
  prealbumina: { label: "Prealbúmina", unit: "mg/dL", min: 1, max: 60, step: 0.1 },
  linfocitos: { label: "Linfocitos totales", unit: "/mm³", min: 0, max: 10000, step: 10 },
  transferrina: { label: "Transferrina", unit: "mg/dL", min: 10, max: 600, step: 1 },
  ccth: { label: "Capacidad total de fijación de hierro (CCTH)", unit: "mg/dL", min: 50, max: 700, step: 1 },
  pcr: { label: "Proteína C reactiva", unit: "mg/L", min: 0, max: 500, step: 0.1 },
  agpa: { label: "α-1 glucoproteína ácida", unit: "mg/dL", min: 1, max: 500, step: 1 },
  reactividad: { label: "Prueba de reactividad cutánea", options: [{ value: "0", label: "No reactiva" }, { value: "1", label: "< 5 mm" }, { value: "2", label: "≥ 5 mm" }] },
  creatinina_orina: { label: "Creatinina en orina", unit: "mg/24 h", min: 50, max: 4000, step: 1 },
  creatinina_esperada: { label: "Creatinina esperada para la talla", unit: "mg/24 h", min: 300, max: 3000, step: 1 },
  actividad_iom: { label: "Nivel de actividad física", options: [{ value: "sedentaria", label: "Sedentaria" }, { value: "poco", label: "Poco activa" }, { value: "activa", label: "Activa" }, { value: "muy", label: "Muy activa" }] },
  obesidad: { label: "Obesidad", options: [{ value: "0", label: "No" }, { value: "1", label: "Sí" }] },
  ventilador: { label: "Respiración", options: [{ value: "0", label: "Espontánea" }, { value: "1", label: "Dependiente del ventilador" }] },
  traumatismo: { label: "Traumatismo", options: [{ value: "0", label: "No" }, { value: "1", label: "Sí" }] },
  quemadura: { label: "Quemadura", options: [{ value: "0", label: "No" }, { value: "1", label: "Sí" }] },
  grasa_pct: { label: "Grasa corporal", unit: "%", min: 2, max: 70, step: 0.1 },
  creatinina: { label: "Creatinina sérica", unit: "mg/dL", min: 0.1, max: 20, step: 0.01 },
  raza_afro: { label: "Ascendencia afroamericana", options: [{ value: "0", label: "No" }, { value: "1", label: "Sí" }] },
  amb_valor: { label: "Área muscular del brazo", unit: "cm²", min: 5, max: 150, step: 0.1 },
  pab: { label: "Pliegue abdominal", unit: "mm", min: 1, max: 80, step: 0.5 },
  pmu: { label: "Pliegue de muslo", unit: "mm", min: 1, max: 80, step: 0.5 },
  ppa: { label: "Pliegue de pantorrilla", unit: "mm", min: 1, max: 80, step: 0.5 },
  pb_contraido: { label: "Perímetro de brazo flexionado y contraído", unit: "cm", min: 10, max: 80, step: 0.1 },
  antebrazo: { label: "Perímetro de antebrazo", unit: "cm", min: 10, max: 60, step: 0.1 },
  torax_c: { label: "Perímetro de tórax mesoesternal", unit: "cm", min: 40, max: 200, step: 0.1 },
  cefalico: { label: "Perímetro cefálico", unit: "cm", min: 25, max: 70, step: 0.1 },
  biacromial: { label: "Diámetro biacromial", unit: "cm", min: 20, max: 60, step: 0.1 },
  biiliocrestal: { label: "Diámetro biiliocrestal", unit: "cm", min: 15, max: 50, step: 0.1 },
  torax_t: { label: "Diámetro de tórax transverso", unit: "cm", min: 15, max: 50, step: 0.1 },
  torax_ap: { label: "Diámetro de tórax anteroposterior", unit: "cm", min: 10, max: 40, step: 0.1 },
  humero: { label: "Diámetro de húmero", unit: "cm", min: 3, max: 12, step: 0.01 },
  femur: { label: "Diámetro de fémur", unit: "cm", min: 5, max: 15, step: 0.01 },
  talla_sentado: { label: "Talla sentado", unit: "cm", min: 40, max: 120, step: 0.1 },
  peso_pre: { label: "Peso antes del entrenamiento", unit: "kg", min: 20, max: 250, step: 0.05 },
  peso_post: { label: "Peso después del entrenamiento", unit: "kg", min: 20, max: 250, step: 0.05 },
  duracion_h: { label: "Duración del entrenamiento", unit: "h", min: 0.25, max: 12, step: 0.25 },
  liquido_ingerido: { label: "Líquido ingerido durante", unit: "L", min: 0, max: 15, step: 0.05 },
  orina: { label: "Orina durante", unit: "L", min: 0, max: 5, step: 0.05 },
  carga_entrenamiento: { label: "Carga de entrenamiento", options: [{ value: "ligera", label: "Ligera (baja intensidad o habilidad)" }, { value: "moderada", label: "Moderada (~1 h/día)" }, { value: "alta", label: "Alta (1–3 h/día)" }, { value: "muy_alta", label: "Muy alta (> 4–5 h/día)" }] },
  nrs_estado: { label: "NRS: deterioro del estado nutricio", options: [{ value: "0", label: "0 · Normal" }, { value: "1", label: "1 · Pérdida > 5 % en 3 meses o ingesta 50–75 %" }, { value: "2", label: "2 · Pérdida > 5 % en 2 meses, IMC 18.5–20.5 o ingesta 25–60 %" }, { value: "3", label: "3 · Pérdida > 5 % en 1 mes, IMC < 18.5 o ingesta 0–25 %" }] },
  nrs_severidad: { label: "NRS: severidad de la enfermedad", options: [{ value: "0", label: "0 · Requerimientos normales" }, { value: "1", label: "1 · Fractura de cadera, crónicos con complicación, EPOC, diálisis, diabetes, cáncer" }, { value: "2", label: "2 · Cirugía abdominal mayor, EVC, neumonía severa, hematológico" }, { value: "3", label: "3 · Trauma craneal, trasplante de médula, UCI (APACHE > 10)" }] },
  glim_perdida: { label: "GLIM: pérdida de peso", options: [{ value: "0", label: "No significativa" }, { value: "1", label: "> 5 % en 6 meses o 10–20 % en más de 6 meses" }, { value: "2", label: "> 10 % en 6 meses o > 20 % en más de 6 meses" }] },
  glim_musculo: { label: "GLIM: masa muscular reducida", options: [{ value: "0", label: "No" }, { value: "1", label: "Déficit leve a moderado" }, { value: "2", label: "Déficit severo" }] },
  glim_ingesta: { label: "GLIM: ingesta ≤ 50 % > 1 semana, reducción > 2 semanas o malabsorción", options: [{ value: "0", label: "No" }, { value: "1", label: "Sí" }] },
  glim_inflamacion: { label: "GLIM: enfermedad aguda o crónica con inflamación", options: [{ value: "0", label: "No" }, { value: "1", label: "Sí" }] },
  dias_sin_ingesta: { label: "Días con ingesta escasa o nula", unit: "días", min: 0, max: 120, step: 1 },
  electrolitos_bajos: { label: "K, P o Mg bajos antes de alimentar", options: [{ value: "0", label: "No" }, { value: "1", label: "Sí" }] },
  antecedentes_riesgo: { label: "Alcohol, insulina, quimioterapia, antiácidos o diuréticos", options: [{ value: "0", label: "No" }, { value: "1", label: "Sí" }] },
  edad_meses: { label: "Edad en meses", unit: "meses", min: 0, max: 228, step: 0.1 },
  peso_pregestacional: { label: "Peso pregestacional", unit: "kg", min: 30, max: 250, step: 0.1 },
  semanas_gestacion: { label: "Semanas de gestación", unit: "semanas", min: 1, max: 42, step: 1 },
  etapa_materna: { label: "Etapa", options: [{ value: "t1", label: "1.er trimestre" }, { value: "t2", label: "2.º trimestre" }, { value: "t3", label: "3.er trimestre" }, { value: "l1", label: "Lactancia 0–6 meses" }, { value: "l2", label: "Lactancia 7–12 meses" }] },
  get_base: { label: "Requerimiento sin embarazo", unit: "kcal/día", min: 800, max: 5000, step: 10 },
  mna_ingesta: { label: "MNA A: ¿comió menos en 3 meses?", options: [{ value: "0", label: "Mucho menos" }, { value: "1", label: "Moderadamente menos" }, { value: "2", label: "Igual" }] },
  mna_peso: { label: "MNA B: pérdida de peso en 3 meses", options: [{ value: "0", label: "> 3 kg" }, { value: "1", label: "No sabe" }, { value: "2", label: "1–3 kg" }, { value: "3", label: "Sin pérdida" }] },
  mna_movilidad: { label: "MNA C: movilidad", options: [{ value: "0", label: "Cama o silla" }, { value: "1", label: "Se levanta pero no sale" }, { value: "2", label: "Sale de casa" }] },
  mna_estres: { label: "MNA D: estrés o enfermedad aguda en 3 meses", options: [{ value: "0", label: "Sí" }, { value: "2", label: "No" }] },
  mna_neuro: { label: "MNA E: problemas neuropsicológicos", options: [{ value: "0", label: "Demencia o depresión grave" }, { value: "1", label: "Demencia leve" }, { value: "2", label: "Sin problemas" }] },
};

export type Values = Partial<Record<InputKey, number | string>>;
export type FormulaResult = {
  value: number; unit: string; display?: string;
  interpretation?: string; tone?: Tone;
  formula: string; extra?: { label: string; value: string }[]; notes?: string[];
};
export type FormulaDef = {
  id: string; category: Category; label: string; source: string;
  inputs: InputKey[]; optional?: InputKey[];
  /** Grupo de edad al que aplica (se omite en la evaluación automática fuera de él) */
  ages?: [number, number];
  compute: (v: V) => FormulaResult | null;
};

// Lectura tipada de los valores
type V = { n: (k: InputKey) => number; s: (k: InputKey) => string; has: (k: InputKey) => boolean; sex: Sex };
const r = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const f = (x: number, d = 1) => r(x, d).toLocaleString("es-MX", { maximumFractionDigits: d });
const M = (v: V) => v.sex === "M";

/** Interpretación del IMC según la OMS */
export function bmiClass(bmi: number): { label: string; tone: Tone } {
  if (bmi < 16) return { label: "Delgadez severa", tone: "bajo" };
  if (bmi < 17) return { label: "Delgadez moderada", tone: "bajo" };
  if (bmi < 18.5) return { label: "Delgadez leve", tone: "limite" };
  if (bmi < 25) return { label: "Normal", tone: "normal" };
  if (bmi < 30) return { label: "Sobrepeso", tone: "limite" };
  if (bmi < 35) return { label: "Obesidad grado I", tone: "alto" };
  if (bmi < 40) return { label: "Obesidad grado II", tone: "alto" };
  return { label: "Obesidad grado III", tone: "alto" };
}

/** IMC en el adulto mayor: Sociedad Española de Nutrición Parenteral y Enteral y Sociedad Española de Geriatría y Gerontología, 2007 */
export function bmiClassOlder(bmi: number): { label: string; tone: Tone } {
  if (bmi < 16) return { label: "Desnutrición severa", tone: "bajo" };
  if (bmi < 17) return { label: "Desnutrición moderada", tone: "bajo" };
  if (bmi < 18.5) return { label: "Desnutrición leve", tone: "bajo" };
  if (bmi < 22) return { label: "Peso insuficiente", tone: "limite" };
  if (bmi < 27) return { label: "Peso normal", tone: "normal" };
  if (bmi < 30) return { label: "Sobrepeso", tone: "limite" };
  if (bmi < 35) return { label: "Obesidad grado I", tone: "alto" };
  if (bmi < 40) return { label: "Obesidad grado II", tone: "alto" };
  if (bmi < 50) return { label: "Obesidad grado III", tone: "alto" };
  return { label: "Obesidad grado IV (extrema)", tone: "alto" };
}

/** Etapa de enfermedad renal crónica por tasa de filtración glomerular (KDIGO 2012) */
export function ckdStage(gfr: number): { label: string; tone: Tone } {
  if (gfr >= 90) return { label: "G1: normal o alta", tone: "normal" };
  if (gfr >= 60) return { label: "G2: ligeramente disminuida", tone: "normal" };
  if (gfr >= 45) return { label: "G3a: ligera a moderadamente disminuida", tone: "limite" };
  if (gfr >= 30) return { label: "G3b: moderada a gravemente disminuida", tone: "alto" };
  if (gfr >= 15) return { label: "G4: gravemente disminuida", tone: "alto" };
  return { label: "G5: falla renal", tone: "alto" };
}

/** % de grasa corporal: American College of Sports Medicine (2005) */
export function fatAcsm(pct: number, sex: Sex): { label: string; tone: Tone } {
  const [ess, ath, gym, ok] = sex === "M" ? [6, 14, 18, 26] : [14, 21, 25, 32];
  if (pct < ess) return { label: "Grasa esencial", tone: "bajo" };
  if (pct < ath) return { label: "Atletas", tone: "normal" };
  if (pct < gym) return { label: "Gimnasio (fitness)", tone: "normal" };
  if (pct < ok) return { label: "Aceptable", tone: "normal" };
  return { label: "Acrecentada (obesidad)", tone: "alto" };
}

const fris = (key: FrisanchoKey, value: number, v: V, kind: "musculo" | "grasa") => {
  const p = frisanchoPercentile(key, value, v.n("edad"), v.sex);
  const i = kind === "musculo" ? muscleByPercentile(p.percentile) : fatByPercentile(p.percentile);
  return {
    interpretation: `${i.label} (percentil ≈ ${f(p.percentile, 0)})`, tone: i.tone,
    extra: [{ label: "Percentil 50 para su edad y sexo", value: String(p.p50) }],
    notes: p.outOfRange ? ["Las tablas de Frisancho son para 18 a 59.9 años: se usó el grupo de edad más cercano."] : undefined,
  };
};

const ironTransferrin = (ccth: number) => [
  { label: "Blackburn (0.8 × CCTH − 43)", value: `${f(0.8 * ccth - 43, 0)} mg/dL` },
  { label: "Grant (0.87 × CCTH + 10)", value: `${f(0.87 * ccth + 10, 0)} mg/dL` },
  { label: "Stromberg (0.76 × CCTH + 18)", value: `${f(0.76 * ccth + 18, 0)} mg/dL` },
];

const IOM_AF: Record<"normal" | "sobrepeso", Record<Sex, Record<string, number>>> = {
  normal: { M: { sedentaria: 1, poco: 1.12, activa: 1.27, muy: 1.54 }, F: { sedentaria: 1, poco: 1.14, activa: 1.27, muy: 1.45 } },
  sobrepeso: { M: { sedentaria: 1, poco: 1.12, activa: 1.29, muy: 1.59 }, F: { sedentaria: 1, poco: 1.16, activa: 1.27, muy: 1.44 } },
};

// Frisancho 1990: índice de anchura de codo (codo mm × 100 / talla cm) por edad. [edad desde, pequeña <, grande >]
const ELBOW: Record<Sex, [number, number, number][]> = {
  M: [[18, 38.4, 41.6], [25, 38.6, 41.8], [30, 38.6, 42.1], [35, 39.1, 42.4], [40, 39.3, 42.5], [45, 39.6, 43.0], [50, 39.9, 43.3], [55, 40.2, 43.8], [60, 40.2, 43.6]],
  F: [[18, 35.2, 38.6], [25, 35.7, 38.7], [30, 35.7, 39.0], [35, 36.2, 39.8], [40, 36.7, 40.2], [45, 36.7, 40.7], [50, 37.2, 41.6], [55, 37.8, 41.9], [60, 38.2, 41.8]],
};

const LOSS: Record<string, [number, number, string]> = { "1s": [1, 2, "1 semana"], "1m": [5, 5, "1 mes"], "3m": [7.5, 7.5, "3 meses"], "6m": [10, 10, "6 meses"] };

const BASE_FORMULAS: FormulaDef[] = [
  // ───────── Peso
  {
    id: "imc", category: "peso", label: "Índice de masa corporal (IMC)", source: "Quetelet; clasificación OMS 2006 y NOM-008-SSA3-2010", inputs: ["peso", "talla"],
    compute: (v) => {
      const bmi = v.n("peso") / (v.n("talla") / 100) ** 2, old = v.has("edad") && v.n("edad") >= 60, c = old ? bmiClassOlder(bmi) : bmiClass(bmi);
      const short = !old && v.has("sexo") && v.n("talla") < (M(v) ? 160 : 150);
      return {
        value: r(bmi), unit: "kg/m²", interpretation: c.label, tone: c.tone, formula: `${f(v.n("peso"))} ÷ ${f(v.n("talla") / 100, 2)}²`,
        notes: old ? ["Adulto mayor: clasificación SENPE/SEGG 2007."] : short ? ["Estatura baja (NOM-008): sobrepeso desde 23 y obesidad desde 25 kg/m²."] : undefined,
      };
    },
  },
  {
    id: "peso_teorico_imc", category: "peso", label: "Peso teórico mínimo y máximo (IMC 18.5–24.9)", source: "OMS", inputs: ["talla"],
    compute: (v) => {
      const t2 = (v.n("talla") / 100) ** 2;
      return { value: r(t2 * 21.7), unit: "kg", display: `${f(t2 * 18.5)}–${f(t2 * 24.9)} kg`, formula: `${f(v.n("talla") / 100, 2)}² × 18.5 y × 24.9`, extra: [{ label: "Peso para IMC 22", value: `${f(t2 * 22)} kg` }] };
    },
  },
  {
    id: "peso_teorico_metlife", category: "peso", label: "Peso teórico por talla", source: "Metropolitan Life Insurance Company, 1983", inputs: ["talla"],
    compute: (v) => ({ value: r(50 + 0.75 * (v.n("talla") - 150)), unit: "kg", formula: `50 + 0.75 × (${f(v.n("talla"))} − 150)` }),
  },
  {
    id: "peso_teorico_hamwi", category: "peso", label: "Peso teórico por talla y complexión", source: "Hamwi, 1964", inputs: ["sexo", "talla"], optional: ["complexion"],
    compute: (v) => {
      const inches = v.n("talla") / 2.54, fcc = v.has("complexion") ? v.n("complexion") : 1;
      const lb = M(v) ? 106 + 6 * (inches - 60) : 100 + 5 * (inches - 60);
      return { value: r(lb * 0.45359 * fcc), unit: "kg", formula: `(${M(v) ? "106 + 6" : "100 + 5"} × (${f(inches)} pulg − 60)) × 0.45359 × ${fcc}` };
    },
  },
  {
    id: "peso_teorico_robinson", category: "peso", label: "Peso teórico por talla y sexo", source: "Robinson, 1983", inputs: ["sexo", "talla"],
    compute: (v) => {
      const inches = v.n("talla") / 2.54, [a, b] = M(v) ? [51.65, 1.85] : [48.67, 1.65];
      return { value: r(a + b * (inches - 60)), unit: "kg", formula: `${a} + ${b} × (${f(v.n("talla"))} ÷ 2.54 − 60)` };
    },
  },
  {
    id: "peso_teorico_hamwi_aspen", category: "peso", label: "Peso teórico Hamwi (versión métrica, ASPEN)", source: "Guías ASPEN", inputs: ["sexo", "talla"],
    compute: (v) => {
      const [a, b] = M(v) ? [48, 1.1] : [45, 0.9];
      return { value: r(a + (v.n("talla") - 150) * b), unit: "kg", formula: `${a} + (${f(v.n("talla"))} − 150) × ${b}` };
    },
  },
  {
    id: "peso_teorico_lorentz_edad", category: "peso", label: "Peso teórico por talla, sexo y edad", source: "Lorentz, 1929", inputs: ["sexo", "talla", "edad"],
    compute: (v) => {
      const d = M(v) ? 4 : 2.5;
      return { value: r(v.n("talla") - 100 - ((v.n("talla") - 150) + (v.n("edad") - 20)) / d), unit: "kg", formula: `${f(v.n("talla"))} − 100 − ((${f(v.n("talla"))} − 150) + (${v.n("edad")} − 20)) ÷ ${d}` };
    },
  },
  {
    id: "peso_ajustado", category: "peso", label: "Peso teórico corregido por obesidad", source: "Wilkens, 1984", inputs: ["peso", "talla"], optional: ["peso_teorico"],
    compute: (v) => {
      const pt = v.has("peso_teorico") ? v.n("peso_teorico") : 50 + 0.75 * (v.n("talla") - 150);
      return { value: r((v.n("peso") - pt) * 0.25 + pt), unit: "kg", formula: `(${f(v.n("peso"))} − ${f(pt)}) × 0.25 + ${f(pt)}`, notes: v.has("peso_teorico") ? undefined : ["Peso teórico por talla (Metropolitan Life)."] };
    },
  },
  {
    id: "pct_peso_teorico", category: "peso", label: "Porcentaje de peso teórico", source: "(Peso actual × 100) / peso teórico", inputs: ["peso", "talla"], optional: ["peso_teorico"],
    compute: (v) => {
      const pt = v.has("peso_teorico") ? v.n("peso_teorico") : 50 + 0.75 * (v.n("talla") - 150), p = (v.n("peso") * 100) / pt;
      const [label, tone]: [string, Tone] = p < 70 ? ["Desnutrición severa", "bajo"] : p < 80 ? ["Desnutrición moderada", "bajo"] : p <= 90 ? ["Desnutrición leve", "limite"] : p <= 120 ? ["Aceptable", "normal"] : ["Exceso o sobrepeso", "alto"];
      return { value: r(p), unit: "%", interpretation: label, tone, formula: `${f(v.n("peso"))} × 100 ÷ ${f(pt)}` };
    },
  },
  {
    id: "pct_peso_habitual", category: "peso", label: "Porcentaje de peso habitual", source: "(Peso actual × 100) / peso habitual", inputs: ["peso", "peso_habitual"],
    compute: (v) => {
      const p = (v.n("peso") * 100) / v.n("peso_habitual");
      const [label, tone]: [string, Tone] = p <= 55 ? ["Peso mínimo de sobrevida", "bajo"] : p < 75 ? ["Desnutrición severa", "bajo"] : p < 85 ? ["Desnutrición moderada", "bajo"] : p <= 90 ? ["Desnutrición leve", "limite"] : ["Sin desnutrición por peso", "normal"];
      return { value: r(p), unit: "%", interpretation: label, tone, formula: `${f(v.n("peso"))} × 100 ÷ ${f(v.n("peso_habitual"))}` };
    },
  },
  {
    id: "pct_perdida_peso", category: "peso", label: "Porcentaje de pérdida de peso", source: "((Peso anterior − actual) / anterior) × 100; Blackburn", inputs: ["peso", "peso_anterior", "periodo"],
    compute: (v) => {
      const p = ((v.n("peso_anterior") - v.n("peso")) / v.n("peso_anterior")) * 100;
      const [sig, sev, when] = LOSS[v.s("periodo")] ?? LOSS["1m"];
      const [label, tone]: [string, Tone] = p > sev ? ["Pérdida severa", "alto"] : p >= sig ? ["Pérdida significativa", "limite"] : ["Pérdida no significativa", "normal"];
      return { value: r(p), unit: "%", interpretation: `${label} en ${when}`, tone, formula: `(${f(v.n("peso_anterior"))} − ${f(v.n("peso"))}) ÷ ${f(v.n("peso_anterior"))} × 100` };
    },
  },
  {
    id: "peso_amputacion", category: "peso", label: "Peso teórico corregido por amputación", source: "Osterkamp, 1995", inputs: ["peso_teorico", "amputacion"],
    compute: (v) => ({ value: r(((100 - v.n("amputacion")) / 100) * v.n("peso_teorico")), unit: "kg", formula: `(100 − ${v.n("amputacion")}) ÷ 100 × ${f(v.n("peso_teorico"))}` }),
  },
  {
    id: "peso_edema", category: "peso", label: "Peso corregido por edema", source: "Riella y Martins, 2004", inputs: ["peso", "edema"],
    compute: (v) => ({ value: r(v.n("peso") - v.n("edema")), unit: "kg", formula: `${f(v.n("peso"))} − ${v.n("edema")} kg de exceso hídrico` }),
  },
  {
    id: "peso_chumlea", category: "peso", label: "Peso estimado (adulto mayor que no puede pesarse)", source: "Chumlea y colaboradores, 1988", inputs: ["sexo", "pb", "pse", "largo_pierna", "pantorrilla"], ages: [60, 120],
    compute: (v) => {
      const [a, b, c, d, k] = M(v) ? [1.73, 0.37, 1.16, 0.98, 81.69] : [0.98, 0.4, 0.87, 1.27, 62.35];
      const pse = v.n("pse") / 10;
      return { value: r(a * v.n("pb") + b * pse + c * v.n("largo_pierna") + d * v.n("pantorrilla") - k), unit: "kg", formula: `${a}×${f(v.n("pb"))} + ${b}×${f(pse)} cm + ${c}×${f(v.n("largo_pierna"))} + ${d}×${f(v.n("pantorrilla"))} − ${k}` };
    },
  },

  // ───────── Talla y superficie
  {
    id: "talla_hemienvergadura", category: "talla", label: "Talla por hemienvergadura", source: "Hirani 2010 (adultos); Bassey 1986 (≥ 60 años)", inputs: ["sexo", "edad", "hemienvergadura"],
    compute: (v) => {
      const h = v.n("hemienvergadura"), old = v.n("edad") >= 60;
      const [a, b] = old ? (M(v) ? [1.4, 57.8] : [1.35, 60.1]) : M(v) ? [1.33, 65.8] : [1.31, 64.0];
      return { value: r(b + a * h), unit: "cm", formula: `${b} + ${a} × ${f(h)}`, notes: [old ? "Ecuación de Bassey (población europea, adultos mayores)." : "Ecuación de Hirani (adultos jóvenes)."] };
    },
  },
  {
    id: "talla_rodilla_maleolo", category: "talla", label: "Talla por distancia rodilla-maléolo", source: "Arango y Zamora, 1995 (población colombiana)", inputs: ["sexo", "edad", "rodilla_maleolo"],
    compute: (v) => {
      const [a, b, c] = M(v) ? [1.121, 0.117, 119.6] : [1.263, 0.159, 107.7];
      return { value: r(a * v.n("rodilla_maleolo") - b * v.n("edad") + c), unit: "cm", formula: `${a} × ${f(v.n("rodilla_maleolo"))} − ${b} × ${v.n("edad")} + ${c}` };
    },
  },
  {
    id: "talla_rodilla", category: "talla", label: "Talla por altura de rodilla", source: "Mendoza-Núñez 2002 (mexicanos ≥ 60 años); Chumlea 1994 (adultos)", inputs: ["sexo", "edad", "largo_pierna"],
    compute: (v) => {
      const L = v.n("largo_pierna"), e = v.n("edad"), old = e >= 60;
      const t = old ? (M(v) ? 52.6 + 2.17 * L : 73.7 + 1.99 * L - 0.23 * e) : M(v) ? 71.85 + 1.88 * L : 70.25 + 1.87 * L - 0.06 * e;
      const txt = old ? (M(v) ? `52.6 + 2.17 × ${f(L)}` : `73.7 + 1.99 × ${f(L)} − 0.23 × ${e}`) : M(v) ? `71.85 + 1.88 × ${f(L)}` : `70.25 + 1.87 × ${f(L)} − 0.06 × ${e}`;
      return { value: r(t), unit: "cm", formula: txt, notes: [old ? "Mendoza-Núñez (población mexicana, adultos mayores)." : "Chumlea (adultos)."] };
    },
  },
  {
    id: "superficie_corporal", category: "talla", label: "Área de superficie corporal", source: "Mosteller, 1987; DuBois y DuBois, 1916", inputs: ["peso", "talla"],
    compute: (v) => {
      const m = Math.sqrt((v.n("talla") * v.n("peso")) / 3600), d = 0.007184 * v.n("talla") ** 0.725 * v.n("peso") ** 0.425;
      return { value: r(m, 2), unit: "m²", formula: `√(${f(v.n("talla"))} × ${f(v.n("peso"))} ÷ 3600)`, extra: [{ label: "DuBois", value: `${f(d, 2)} m²` }] };
    },
  },
  {
    id: "complexion_codo", category: "talla", label: "Complexión por anchura de codo", source: "Frisancho, 1990", inputs: ["sexo", "edad", "talla", "codo"], ages: [18, 120],
    compute: (v) => {
      const idx = (v.n("codo") * 100) / v.n("talla");
      const [, small, large] = [...ELBOW[v.sex]].reverse().find(([from]) => v.n("edad") >= from) ?? ELBOW[v.sex][0];
      const label = idx < small ? "Pequeña" : idx > large ? "Grande" : "Mediana";
      return { value: r(idx), unit: "", interpretation: label, tone: "normal", formula: `${v.n("codo")} mm × 100 ÷ ${f(v.n("talla"))}`, extra: [{ label: "Corte para su edad", value: `pequeña < ${small} · grande > ${large}` }] };
    },
  },
  {
    id: "complexion_muneca", category: "talla", label: "Complexión por perímetro de muñeca", source: "Grant, 1980", inputs: ["sexo", "talla", "muneca"],
    compute: (v) => {
      const c = v.n("talla") / v.n("muneca"), [s, m] = M(v) ? [10.4, 9.6] : [11, 10.1];
      return { value: r(c), unit: "", interpretation: c > s ? "Pequeña" : c >= m ? "Mediana" : "Grande", tone: "normal", formula: `${f(v.n("talla"))} ÷ ${f(v.n("muneca"))}` };
    },
  },

  // ───────── Composición corporal
  {
    id: "grasa_deurenberg", category: "composicion", label: "% de grasa por IMC", source: "Deurenberg y colaboradores, 1991", inputs: ["sexo", "edad", "peso", "talla"],
    compute: (v) => {
      const bmi = v.n("peso") / (v.n("talla") / 100) ** 2, g = 1.2 * bmi + 0.23 * v.n("edad") - 10.8 * (M(v) ? 1 : 0) - 5.4, c = fatAcsm(g, v.sex);
      return { value: r(g), unit: "%", interpretation: c.label, tone: c.tone, formula: `1.20 × ${f(bmi)} + 0.23 × ${v.n("edad")} − 10.8 × ${M(v) ? 1 : 0} − 5.4`, extra: [{ label: "Masa libre de grasa", value: `${f(v.n("peso") - (g * v.n("peso")) / 100)} kg` }] };
    },
  },
  {
    id: "grasa_garrow", category: "composicion", label: "Grasa corporal por IMC y talla", source: "Garrow y Webster, 1985", inputs: ["sexo", "peso", "talla"],
    compute: (v) => {
      const t2 = (v.n("talla") / 100) ** 2, bmi = v.n("peso") / t2, [a, b] = M(v) ? [0.715, 12.1] : [0.713, 9.74];
      const kg = (a * bmi - b) * t2, pct = (kg / v.n("peso")) * 100, c = fatAcsm(pct, v.sex);
      return { value: r(kg), unit: "kg", interpretation: `${f(pct)} % · ${c.label}`, tone: c.tone, formula: `(${a} × ${f(bmi)} − ${b}) × ${f(v.n("talla") / 100, 2)}²`, extra: [{ label: "Masa libre de grasa", value: `${f(v.n("peso") - kg)} kg` }] };
    },
  },
  {
    id: "grasa_lean", category: "composicion", label: "% de grasa por circunferencia de cintura", source: "Lean y colaboradores, 1996", inputs: ["sexo", "edad", "cintura"], optional: ["peso"],
    compute: (v) => {
      const g = M(v) ? 0.567 * v.n("cintura") + 0.101 * v.n("edad") - 31.8 : 0.439 * v.n("cintura") + 0.221 * v.n("edad") - 9.4, c = fatAcsm(g, v.sex);
      return { value: r(g), unit: "%", interpretation: c.label, tone: c.tone, formula: M(v) ? `0.567 × ${f(v.n("cintura"))} + 0.101 × ${v.n("edad")} − 31.8` : `0.439 × ${f(v.n("cintura"))} + 0.221 × ${v.n("edad")} − 9.4`, extra: v.has("peso") ? [{ label: "Masa libre de grasa", value: `${f(v.n("peso") * (1 - g / 100))} kg` }] : undefined };
    },
  },
  {
    id: "grasa_durnin", category: "composicion", label: "% de grasa por 4 pliegues", source: "Durnin y Womersley, 1974; Siri, 1956", inputs: ["sexo", "edad", "pbi", "pt", "pse", "psi"], optional: ["peso"],
    compute: (v) => {
      const sum = v.n("pbi") + v.n("pt") + v.n("pse") + v.n("psi"), e = v.n("edad");
      const T: Record<Sex, [number, number, number][]> = {
        M: [[19, 1.162, 0.063], [29, 1.1631, 0.0632], [39, 1.1422, 0.0544], [49, 1.162, 0.07], [Infinity, 1.1715, 0.0779]],
        F: [[19, 1.1549, 0.0678], [29, 1.1599, 0.0717], [39, 1.1423, 0.0632], [49, 1.1333, 0.0612], [Infinity, 1.1339, 0.0645]],
      };
      const [, c, m] = T[v.sex].find(([max]) => e <= max)!, dc = c - m * Math.log10(sum), g = (4.95 / dc - 4.5) * 100, a = fatAcsm(g, v.sex);
      const p = e >= 18 ? frisanchoPercentile("grasa", g, e, v.sex) : null;
      return {
        value: r(g), unit: "%", interpretation: a.label + (p ? ` · Frisancho: ${fatByPercentile(p.percentile).label}` : ""), tone: a.tone,
        formula: `DC = ${c} − ${m} × log₁₀(${f(sum)}) = ${f(dc, 4)}; %G = (4.95 ÷ DC − 4.50) × 100`,
        extra: [{ label: "Suma de 4 pliegues", value: `${f(sum)} mm` }, ...(v.has("peso") ? [{ label: "Masa libre de grasa", value: `${f(v.n("peso") * (1 - g / 100))} kg` }] : [])],
      };
    },
  },
  {
    id: "composicion_2c", category: "composicion", label: "Grasa y masa libre de grasa (modelo de dos compartimentos)", source: "Behnke: peso = MG + MLG", inputs: ["peso", "grasa_pct"], optional: ["sexo"],
    compute: (v) => {
      const mg = (v.n("peso") * v.n("grasa_pct")) / 100, c = v.has("sexo") ? fatAcsm(v.n("grasa_pct"), v.sex) : null;
      return { value: r(mg), unit: "kg de grasa", interpretation: c?.label, tone: c?.tone, formula: `${f(v.n("peso"))} × ${f(v.n("grasa_pct"))} ÷ 100`, extra: [{ label: "Masa libre de grasa", value: `${f(v.n("peso") - mg)} kg` }] };
    },
  },
  {
    id: "grasa_percentil", category: "composicion", label: "% de grasa: percentil para la edad", source: "Frisancho, 1990", inputs: ["sexo", "edad", "grasa_pct"], ages: [18, 120],
    compute: (v) => ({ value: v.n("grasa_pct"), unit: "%", formula: "Tabla de percentiles por edad y sexo", ...fris("grasa", v.n("grasa_pct"), v, "grasa") }),
  },
  {
    id: "agua_corporal", category: "composicion", label: "Agua corporal total", source: "Watson y colaboradores, 1980; Hume-Weyers, 1971", inputs: ["sexo", "edad", "peso", "talla"],
    compute: (v) => {
      const [t, p, e] = [v.n("talla"), v.n("peso"), v.n("edad")];
      const w = M(v) ? 2.447 - 0.09516 * e + 0.1074 * t + 0.3362 * p : -2.097 + 0.1069 * t + 0.2466 * p;
      const h = M(v) ? 0.194786 * t + 0.296785 * p - 14.012934 : 0.344547 * t + 0.183809 * p - 35.270121;
      return { value: r(w), unit: "L", formula: M(v) ? `2.447 − 0.09516 × ${e} + 0.1074 × ${f(t)} + 0.3362 × ${f(p)}` : `−2.097 + 0.1069 × ${f(t)} + 0.2466 × ${f(p)}`, extra: [{ label: "Hume-Weyers", value: `${f(h)} L` }, { label: "% del peso", value: `${f((w / p) * 100)} %` }] };
    },
  },
  {
    id: "masa_muscular_poortmans", category: "composicion", label: "Masa muscular total por perímetros", source: "Poortmans, 2005", inputs: ["sexo", "edad", "talla", "pb", "muslo", "pantorrilla"],
    compute: (v) => {
      const t = v.n("talla") / 100, mmt = t * (0.0064 * v.n("pb") ** 2 + 0.0032 * v.n("muslo") ** 2 + 0.0015 * v.n("pantorrilla") ** 2) + 2.56 * (M(v) ? 1 : 0) + 0.136 * v.n("edad");
      return { value: r(mmt), unit: "kg", formula: `${f(t, 2)} × (0.0064 × ${f(v.n("pb"))}² + 0.0032 × ${f(v.n("muslo"))}² + 0.0015 × ${f(v.n("pantorrilla"))}²) + 2.56 × ${M(v) ? 1 : 0} + 0.136 × ${v.n("edad")}`, notes: ["Validada en población caucásica de 20 a 24 años."] };
    },
  },
  {
    id: "masa_muscular_creatinina", category: "composicion", label: "Masa muscular por creatinina urinaria", source: "Poortmans, 2005", inputs: ["creatinina_orina"],
    compute: (v) => ({ value: r(10.62 * (v.n("creatinina_orina") / 1000) + 6.63), unit: "kg", formula: `10.62 × ${f(v.n("creatinina_orina") / 1000, 2)} g/24 h + 6.63` }),
  },

  // ───────── Brazo (Frisancho)
  {
    id: "amb", category: "brazo", label: "Área muscular del brazo (AMB)", source: "Heymsfield 1982; percentiles Frisancho 1990", inputs: ["sexo", "edad", "pb", "pt"],
    compute: (v) => {
      const amb = (v.n("pb") - Math.PI * (v.n("pt") / 10)) ** 2 / (4 * Math.PI) - (M(v) ? 10 : 6.5);
      return { value: r(amb), unit: "cm²", formula: `(${f(v.n("pb"))} − π × ${f(v.n("pt") / 10, 2)})² ÷ 4π − ${M(v) ? 10 : 6.5}`, ...fris("amb", amb, v, "musculo") };
    },
  },
  {
    id: "masa_muscular_heymsfield", category: "brazo", label: "Masa muscular total por AMB", source: "Heymsfield y colaboradores, 1982", inputs: ["sexo", "talla", "pb", "pt"],
    compute: (v) => {
      const amb = (v.n("pb") - Math.PI * (v.n("pt") / 10)) ** 2 / (4 * Math.PI) - (M(v) ? 10 : 6.5);
      return { value: r(v.n("talla") * (0.0264 + 0.0029 * amb)), unit: "kg", formula: `${f(v.n("talla"))} × (0.0264 + 0.0029 × ${f(amb)})` };
    },
  },
  {
    id: "agb", category: "brazo", label: "Área grasa del brazo (AGB)", source: "Jelliffe 1969; percentiles Frisancho 1990", inputs: ["sexo", "edad", "pb", "pt"],
    compute: (v) => {
      const ab = v.n("pb") ** 2 / (4 * Math.PI), amb = (v.n("pb") - Math.PI * (v.n("pt") / 10)) ** 2 / (4 * Math.PI) - (M(v) ? 10 : 6.5), agb = ab - (amb + (M(v) ? 10 : 6.5));
      return { value: r(agb), unit: "cm²", formula: `AB ${f(ab)} − (AMB ${f(amb)} + ${M(v) ? 10 : 6.5})`, ...withExtra(fris("agb", agb, v, "grasa"), [{ label: "Área total del brazo", value: `${f(ab)} cm²` }]) };
    },
  },
  {
    id: "pct_agb", category: "brazo", label: "Porcentaje del área grasa del brazo", source: "Frisancho, 1990", inputs: ["sexo", "edad", "pb", "pt"],
    compute: (v) => {
      const ab = v.n("pb") ** 2 / (4 * Math.PI), amb = (v.n("pb") - Math.PI * (v.n("pt") / 10)) ** 2 / (4 * Math.PI) - (M(v) ? 10 : 6.5), p = ((ab - (amb + (M(v) ? 10 : 6.5))) / ab) * 100;
      return { value: r(p), unit: "%", formula: `AGB ÷ AB × 100`, ...fris("pagb", p, v, "grasa") };
    },
  },
  {
    id: "pb_percentil", category: "brazo", label: "Perímetro del brazo para la edad", source: "Frisancho, 1990", inputs: ["sexo", "edad", "pb"],
    compute: (v) => ({ value: v.n("pb"), unit: "cm", formula: "Tabla de percentiles por edad y sexo", ...fris("pb", v.n("pb"), v, "musculo") }),
  },
  {
    id: "pt_percentil", category: "brazo", label: "Pliegue tricipital para la edad", source: "Frisancho, 1990", inputs: ["sexo", "edad", "pt"],
    compute: (v) => ({ value: v.n("pt"), unit: "mm", formula: "Tabla de percentiles por edad y sexo", ...fris("pt", v.n("pt"), v, "grasa") }),
  },
  {
    id: "pse_percentil", category: "brazo", label: "Pliegue subescapular para la edad", source: "Frisancho, 1990", inputs: ["sexo", "edad", "pse"],
    compute: (v) => ({ value: v.n("pse"), unit: "mm", formula: "Tabla de percentiles por edad y sexo", ...fris("pse", v.n("pse"), v, "grasa") }),
  },
  {
    id: "suma_pliegues", category: "brazo", label: "Suma de pliegues tríceps + subescapular", source: "Frisancho, 1990", inputs: ["sexo", "edad", "pt", "pse"],
    compute: (v) => {
      const s = v.n("pt") + v.n("pse");
      return { value: r(s), unit: "mm", formula: `${f(v.n("pt"))} + ${f(v.n("pse"))}`, ...fris("sum2", s, v, "grasa") };
    },
  },

  // ───────── Distribución de grasa
  {
    id: "icc", category: "distribucion", label: "Índice cintura-cadera", source: "Gibson 1990 (distribución); Yusuf 2005 (riesgo)", inputs: ["sexo", "cintura", "cadera"],
    compute: (v) => {
      const i = v.n("cintura") / v.n("cadera"), [and, low, high] = M(v) ? [1.0, 0.95, 1.0] : [0.8, 0.8, 0.85];
      const [risk, tone]: [string, Tone] = i <= low ? ["riesgo bajo", "normal"] : i <= high ? ["riesgo moderado", "limite"] : ["riesgo alto", "alto"];
      return { value: r(i, 2), unit: "", interpretation: `${i >= and ? "Androide" : "Ginecoide"} · ${risk} para la salud`, tone, formula: `${f(v.n("cintura"))} ÷ ${f(v.n("cadera"))}` };
    },
  },
  {
    id: "ice", category: "distribucion", label: "Índice cintura-talla", source: "Srinivasan, 2009", inputs: ["cintura", "talla"],
    compute: (v) => {
      const i = v.n("cintura") / v.n("talla");
      return { value: r(i, 2), unit: "", interpretation: i >= 0.5 ? "Con riesgo cardiometabólico" : "Sin riesgo cardiometabólico", tone: i >= 0.5 ? "alto" : "normal", formula: `${f(v.n("cintura"))} ÷ ${f(v.n("talla"))}` };
    },
  },
  {
    id: "cintura_riesgo", category: "distribucion", label: "Circunferencia de cintura y riesgo", source: "OMS 1998; IDF 2005; NIH 1998 (con IMC)", inputs: ["sexo", "cintura"], optional: ["peso", "talla"],
    compute: (v) => {
      const c = v.n("cintura"), [inc, sub] = M(v) ? [94, 102] : [80, 88];
      const [label, tone]: [string, Tone] = c >= sub ? ["Riesgo cardiometabólico sustancialmente aumentado", "alto"] : c >= inc ? ["Riesgo cardiometabólico aumentado (obesidad central, IDF)", "limite"] : ["Sin obesidad central", "normal"];
      const extra: { label: string; value: string }[] = [];
      if (v.has("peso") && v.has("talla")) {
        const bmi = v.n("peso") / (v.n("talla") / 100) ** 2, big = c > sub;
        const nih = bmi < 25 ? (big ? "puede indicar riesgo aun con peso normal" : "sin riesgo adicional") : bmi < 30 ? (big ? "alto" : "aumentado") : bmi < 35 ? (big ? "muy alto" : "alto") : bmi < 40 ? "muy alto" : "extremadamente alto";
        extra.push({ label: "Riesgo con IMC (NIH)", value: nih });
      }
      return { value: c, unit: "cm", interpretation: label, tone, formula: `Cortes ${M(v) ? "hombre" : "mujer"}: ≥ ${inc} aumentado · ≥ ${sub} sustancial`, extra };
    },
  },
  {
    id: "grasa_intraabdominal", category: "distribucion", label: "Área de grasa intraabdominal", source: "Després y colaboradores, 1991", inputs: ["edad", "cintura"],
    compute: (v) => {
      const a = 2.125 * v.n("edad") + 2.843 * v.n("cintura") - 225.39;
      return { value: r(a), unit: "cm²", interpretation: a >= 130 ? "Grasa visceral aumentada (≥ 130 cm²)" : "Por debajo de 130 cm²", tone: a >= 130 ? "alto" : "normal", formula: `2.125 × ${v.n("edad")} + 2.843 × ${f(v.n("cintura"))} − 225.39` };
    },
  },

  // ───────── Riesgo de nutrición
  {
    id: "must", category: "riesgo", label: "MUST: detección universal de desnutrición", source: "BAPEN, 2003", inputs: ["peso", "talla", "peso_anterior", "enfermedad_aguda"],
    compute: (v) => {
      const bmi = v.n("peso") / (v.n("talla") / 100) ** 2, loss = ((v.n("peso_anterior") - v.n("peso")) / v.n("peso_anterior")) * 100;
      const p1 = bmi > 20 ? 0 : bmi >= 18.5 ? 1 : 2, p2 = loss < 5 ? 0 : loss <= 10 ? 1 : 2, p3 = v.n("enfermedad_aguda"), s = p1 + p2 + p3;
      const [label, tone]: [string, Tone] = s === 0 ? ["Riesgo bajo: cuidados habituales", "normal"] : s === 1 ? ["Riesgo medio: observación", "limite"] : ["Riesgo alto: tratamiento nutricio", "alto"];
      return { value: s, unit: "puntos", interpretation: label, tone, formula: `IMC ${f(bmi)} → ${p1} + pérdida ${f(loss)} % en 3–6 meses → ${p2} + enfermedad aguda → ${p3}` };
    },
  },
  {
    id: "irn", category: "riesgo", label: "Índice de riesgo nutricio (NRI)", source: "Buzby, 1988", inputs: ["albumina", "peso", "peso_habitual"],
    compute: (v) => {
      const pct = (v.n("peso") / v.n("peso_habitual")) * 100, i = 1.519 * v.n("albumina") * 10 + 0.417 * pct;
      const [label, tone]: [string, Tone] = i > 100 ? ["Sin riesgo", "normal"] : i >= 97.5 ? ["Riesgo leve", "limite"] : i >= 83.5 ? ["Riesgo moderado", "alto"] : ["Riesgo grave", "alto"];
      return { value: r(i), unit: "", interpretation: label, tone, formula: `1.519 × ${f(v.n("albumina") * 10)} g/L + 0.417 × ${f(pct)} %` };
    },
  },
  {
    id: "inp", category: "riesgo", label: "Índice de nutrición pronóstico (INP)", source: "Buzby, 1980 (cirugía gastrointestinal)", inputs: ["albumina", "pt", "transferrina", "reactividad"],
    compute: (v) => {
      const i = 158 - 16.6 * v.n("albumina") - 0.78 * v.n("pt") - 0.2 * v.n("transferrina") - 5.8 * v.n("reactividad");
      const [label, tone]: [string, Tone] = i < 40 ? ["Riesgo bajo", "normal"] : i < 50 ? ["Riesgo intermedio", "limite"] : ["Riesgo alto", "alto"];
      return { value: r(i), unit: "%", interpretation: label, tone, formula: `158 − 16.6 × ${f(v.n("albumina"))} − 0.78 × ${f(v.n("pt"))} − 0.2 × ${f(v.n("transferrina"), 0)} − 5.8 × ${v.n("reactividad")}` };
    },
  },
  {
    id: "iinp", category: "riesgo", label: "Índice inflamatorio y de nutrición pronóstico (PINI)", source: "Ingenbleek y Carpentier, 1985", inputs: ["pcr", "agpa", "albumina", "prealbumina"],
    compute: (v) => {
      const i = (v.n("pcr") * v.n("agpa")) / (v.n("albumina") * 10 * v.n("prealbumina"));
      const [label, tone]: [string, Tone] = i < 1 ? ["Sin riesgo", "normal"] : i <= 10 ? ["Riesgo bajo", "limite"] : i <= 20 ? ["Riesgo moderado", "alto"] : ["Riesgo grave", "alto"];
      return { value: r(i, 2), unit: "", interpretation: label, tone, formula: `(${f(v.n("pcr"))} × ${f(v.n("agpa"), 0)}) ÷ (${f(v.n("albumina") * 10)} g/L × ${f(v.n("prealbumina"))})` };
    },
  },

  // ───────── Bioquímicos
  {
    id: "desnutricion_bioquimica", category: "bioquimicos", label: "Depleción proteica visceral", source: "Gottschlich y Matarese, 1993; Shakuntla y Chandra, 1985", inputs: ["albumina"], optional: ["prealbumina", "linfocitos", "transferrina"],
    compute: (v) => {
      const grade = (x: number, [l, m, s]: [number, number, number]) => (x >= l ? 0 : x >= m ? 1 : x >= s ? 2 : 3);
      const rows: [string, number, number][] = [["Albúmina", v.n("albumina"), grade(v.n("albumina"), [3.5, 3, 2.5])]];
      if (v.has("prealbumina")) rows.push(["Prealbúmina", v.n("prealbumina"), grade(v.n("prealbumina"), [15, 10, 5])]);
      if (v.has("linfocitos")) rows.push(["Linfocitos", v.n("linfocitos"), grade(v.n("linfocitos"), [2000, 1200, 800])]);
      if (v.has("transferrina")) rows.push(["Transferrina", v.n("transferrina"), grade(v.n("transferrina"), [200, 150, 100])]);
      const names = ["sin depleción", "depleción leve", "depleción moderada", "depleción severa"], worst = Math.max(...rows.map((x) => x[2]));
      return { value: worst, unit: "", display: names[worst], interpretation: `Peor indicador: ${names[worst]}`, tone: (["normal", "limite", "alto", "alto"] as Tone[])[worst], formula: "Clasificación por indicador", extra: rows.map(([n, x, g]) => ({ label: n, value: `${x} → ${names[g]}` })) };
    },
  },
  {
    id: "transferrina_ccth", category: "bioquimicos", label: "Transferrina estimada a partir de CCTH", source: "Blackburn; Grant; Stromberg", inputs: ["ccth"],
    compute: (v) => ({ value: r(0.8 * v.n("ccth") - 43, 0), unit: "mg/dL", formula: `0.8 × ${v.n("ccth")} − 43 (Blackburn)`, extra: ironTransferrin(v.n("ccth")) }),
  },
  {
    id: "tfg_ckd_epi", category: "bioquimicos", label: "Filtración glomerular (CKD-EPI creatinina)", source: "Levey y colaboradores, 2009; etapas KDIGO 2012", inputs: ["sexo", "edad", "creatinina"], optional: ["raza_afro"], ages: [18, 120],
    compute: (v) => {
      const scr = v.n("creatinina"), k = M(v) ? 0.9 : 0.7, a = M(v) ? -0.411 : -0.329, afro = v.has("raza_afro") && v.n("raza_afro") === 1;
      const gfr = 141 * Math.min(scr / k, 1) ** a * Math.max(scr / k, 1) ** -1.209 * 0.993 ** v.n("edad") * (M(v) ? 1 : 1.018) * (afro ? 1.159 : 1), c = ckdStage(gfr);
      return {
        value: r(gfr), unit: "mL/min/1.73 m²", interpretation: c.label, tone: c.tone,
        formula: `141 × mín(${scr}/${k}, 1)^${a} × máx(${scr}/${k}, 1)^−1.209 × 0.993^${v.n("edad")}${M(v) ? "" : " × 1.018"}${afro ? " × 1.159" : ""}`,
        notes: v.n("edad") >= 70 ? ["En mayores de 70 años compara con BIS-1."] : undefined,
      };
    },
  },
  {
    id: "tfg_bis1", category: "bioquimicos", label: "Filtración glomerular en adulto mayor (BIS-1)", source: "Schaeffner y colaboradores, 2012 (Berlin Initiative Study)", inputs: ["sexo", "edad", "creatinina"], ages: [70, 120],
    compute: (v) => {
      const gfr = 3736 * v.n("creatinina") ** -0.87 * v.n("edad") ** -0.95 * (M(v) ? 1 : 0.82), c = ckdStage(gfr);
      return { value: r(gfr), unit: "mL/min/1.73 m²", interpretation: c.label, tone: c.tone, formula: `3736 × ${v.n("creatinina")}^−0.87 × ${v.n("edad")}^−0.95${M(v) ? "" : " × 0.82"}` };
    },
  },
  {
    id: "creatinina_talla", category: "bioquimicos", label: "Índice creatinina-talla", source: "Blackburn, 1977 (esperada: Mackenzie, 1987)", inputs: ["creatinina_orina", "creatinina_esperada"],
    compute: (v) => {
      const p = (v.n("creatinina_orina") * 100) / v.n("creatinina_esperada");
      const [label, tone]: [string, Tone] = p > 80 ? ["Sin depleción muscular", "normal"] : p >= 60 ? ["Depleción muscular leve", "limite"] : p >= 40 ? ["Depleción muscular moderada", "alto"] : ["Depleción muscular severa", "alto"];
      return { value: r(p), unit: "%", interpretation: label, tone, formula: `${v.n("creatinina_orina")} × 100 ÷ ${v.n("creatinina_esperada")}` };
    },
  },

  // ───────── Energía (las ecuaciones de GEB del plan están en energy.ts)
  {
    id: "get_iom", category: "energia", label: "Gasto energético total (IOM 2005, adultos)", source: "Institute of Medicine, 2005", inputs: ["sexo", "edad", "peso", "talla", "actividad_iom"], ages: [19, 120],
    compute: (v) => {
      const bmi = v.n("peso") / (v.n("talla") / 100) ** 2, over = bmi >= 25, af = IOM_AF[over ? "sobrepeso" : "normal"][v.sex][v.s("actividad_iom")] ?? 1;
      const [e, p, w] = [v.n("edad"), v.n("peso"), v.n("talla") / 100];
      const get = M(v) ? (over ? 1086 - 10.1 * e + af * (13.7 * p + 416 * w) : 864 - 9.72 * e + af * (14.2 * p + 503 * w)) : over ? 448 - 7.95 * e + af * (11.4 * p + 619 * w) : 387 - 7.31 * e + af * (10.9 * p + 660.7 * w);
      const txt = M(v) ? (over ? `1086 − 10.1 × ${e} + ${af} × (13.7 × ${f(p)} + 416 × ${f(w, 2)})` : `864 − 9.72 × ${e} + ${af} × (14.2 × ${f(p)} + 503 × ${f(w, 2)})`) : over ? `448 − 7.95 × ${e} + ${af} × (11.4 × ${f(p)} + 619 × ${f(w, 2)})` : `387 − 7.31 × ${e} + ${af} × (10.9 × ${f(p)} + 660.7 × ${f(w, 2)})`;
      return { value: Math.round(get), unit: "kcal/día", formula: txt, notes: [over ? "Ecuación para sobrepeso y obesidad (IMC ≥ 25)." : "Ecuación para peso normal."] };
    },
  },
  {
    id: "energia_aga", category: "energia", label: "Energía por kilo según IMC (paciente hospitalizado)", source: "American Gastroenterological Association, 2001", inputs: ["peso", "talla"],
    compute: (v) => {
      const bmi = v.n("peso") / (v.n("talla") / 100) ** 2, [lo, hi] = bmi < 15 ? [35, 40] : bmi < 20 ? [30, 35] : bmi < 30 ? [20, 25] : [15, 20];
      return { value: Math.round(((lo + hi) / 2) * v.n("peso")), unit: "kcal/día", display: `${Math.round(lo * v.n("peso"))}–${Math.round(hi * v.n("peso"))} kcal/día`, formula: `${f(v.n("peso"))} kg × ${lo}–${hi} kcal/kg (IMC ${f(bmi)})` };
    },
  },
  {
    id: "ireton_jones", category: "energia", label: "Gasto energético (Ireton-Jones, paciente crítico)", source: "Ireton-Jones y Jones, 2002", inputs: ["sexo", "edad", "peso", "ventilador"], optional: ["obesidad", "traumatismo", "quemadura"],
    compute: (v) => {
      const [e, p] = [v.n("edad"), v.n("peso")];
      if (v.n("ventilador") === 1) {
        const g = 1784 - 11 * e + 5 * p + 244 * (M(v) ? 1 : 0) + 239 * (v.has("traumatismo") ? v.n("traumatismo") : 0) + 804 * (v.has("quemadura") ? v.n("quemadura") : 0);
        return { value: Math.round(g), unit: "kcal/día", formula: `1784 − 11 × ${e} + 5 × ${f(p)} + 244 × sexo + 239 × trauma + 804 × quemadura`, notes: ["Paciente dependiente del ventilador."] };
      }
      const ob = v.has("obesidad") ? v.n("obesidad") : 0;
      return { value: Math.round(629 - 11 * e + 25 * p - 609 * ob), unit: "kcal/día", formula: `629 − 11 × ${e} + 25 × ${f(p)} − 609 × ${ob}`, notes: ["Respiración espontánea."] };
    },
  },
  {
    id: "vinken", category: "energia", label: "Gasto energético total (Vinken)", source: "Vinken y colaboradores, 1999", inputs: ["sexo", "edad", "peso", "talla"],
    compute: (v) => {
      const mj = 7.377 - 0.073 * v.n("edad") + 0.0806 * v.n("peso") + 0.0135 * v.n("talla") - (M(v) ? 0 : 1.363);
      return { value: Math.round(mj * 239), unit: "kcal/día", formula: `(7.377 − 0.073 × ${v.n("edad")} + 0.0806 × ${f(v.n("peso"))} + 0.0135 × ${f(v.n("talla"))} − ${M(v) ? 0 : 1.363}) MJ × 239`, extra: [{ label: "En MJ", value: `${f(mj, 2)} MJ/día` }] };
    },
  },
];

export const FORMULAS: FormulaDef[] = [...BASE_FORMULAS, ...SPECIALTY_FORMULAS];

function withExtra<T extends { extra?: { label: string; value: string }[] }>(o: T, extra: { label: string; value: string }[]) {
  return { ...o, extra: [...extra, ...(o.extra ?? [])] };
}

export const FORMULA_BY_ID = Object.fromEntries(FORMULAS.map((d) => [d.id, d]));

/** Calcula una fórmula con los valores dados. Devuelve `missing` si falta un dato obligatorio. */
export function runFormula(id: string, values: Values): { result?: FormulaResult; missing?: InputKey[]; error?: string } {
  const def = FORMULA_BY_ID[id];
  if (!def) return { error: `No existe la fórmula ${id}.` };
  const has = (k: InputKey) => values[k] !== undefined && values[k] !== null && values[k] !== "" && (INPUTS[k].options ? true : Number.isFinite(Number(values[k])));
  const missing = def.inputs.filter((k) => !has(k));
  if (missing.length) return { missing };
  for (const k of [...def.inputs, ...(def.optional ?? [])]) {
    const d = INPUTS[k];
    if (!has(k) || d.options) continue;
    const x = Number(values[k]);
    if ((d.min != null && x < d.min) || (d.max != null && x > d.max)) return { error: `${d.label} fuera de rango (${d.min}–${d.max} ${d.unit ?? ""}).` };
  }
  if (def.inputs.includes("sexo") && values.sexo !== "M" && values.sexo !== "F") return { error: "Sexo no válido." };
  const v: V = { n: (k) => Number(values[k]), s: (k) => String(values[k] ?? ""), has, sex: (values.sexo === "F" ? "F" : "M") as Sex };
  const result = def.compute(v);
  return result && Number.isFinite(result.value) ? { result } : { error: "No se pudo calcular con esos datos." };
}

/** Todas las fórmulas que se pueden calcular con los datos disponibles (para la evaluación automática). */
export function evaluateAll(values: Values) {
  const age = Number(values.edad);
  return FORMULAS.flatMap((d) => {
    if (d.ages && Number.isFinite(age) && (age < d.ages[0] || age > d.ages[1])) return [];
    const res = runFormula(d.id, values);
    return res.result ? [{ def: d, result: res.result }] : [];
  });
}
