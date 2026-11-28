// Fórmulas por especialidad (deportiva ISAK, clínica y materno-infantil). Se suman al registro único
// (`registry.ts`), así que aparecen en la calculadora, la Evaluación completa y el agente.
import type { Sex } from "./anthropometry";
import { somatotype, somatotypeLabel } from "./clinical";
import { INDICATOR_LABEL, interpret, percentile, zscore, type Indicator } from "./who";
import type { FormulaDef, FormulaResult, InputKey, Tone } from "./registry";

type V = { n: (k: InputKey) => number; s: (k: InputKey) => string; has: (k: InputKey) => boolean; sex: Sex };
const r = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const f = (x: number, d = 1) => r(x, d).toLocaleString("es-MX", { maximumFractionDigits: d });
const PH = 170.18; // estatura del Phantom (Ross y Wilson, 1974)
const sum = (v: V, keys: InputKey[]) => keys.reduce((a, k) => a + v.n(k), 0);
const corr = (girth: number, foldMm: number) => girth - Math.PI * (foldMm / 10);

/** Valores Phantom (p, s) y dimensión d para Z = [v·(170.18/talla)^d − p] / s. */
export const PHANTOM: Partial<Record<InputKey, { p: number; s: number; d: number; label: string }>> = {
  peso: { p: 64.58, s: 8.6, d: 3, label: "Peso" },
  talla_sentado: { p: 89.92, s: 4.5, d: 1, label: "Talla sentado" },
  pt: { p: 15.4, s: 4.47, d: 1, label: "Pliegue tríceps" },
  pse: { p: 17.2, s: 5.07, d: 1, label: "Pliegue subescapular" },
  pbi: { p: 8.0, s: 2.0, d: 1, label: "Pliegue bíceps" },
  psi: { p: 22.4, s: 6.8, d: 1, label: "Pliegue cresta ilíaca" },
  pspe: { p: 15.4, s: 4.47, d: 1, label: "Pliegue supraespinal" },
  pab: { p: 25.4, s: 7.78, d: 1, label: "Pliegue abdominal" },
  pmu: { p: 27.0, s: 8.33, d: 1, label: "Pliegue muslo" },
  ppa: { p: 16.0, s: 4.67, d: 1, label: "Pliegue pantorrilla" },
  pb: { p: 26.89, s: 2.33, d: 1, label: "Brazo relajado" },
  pb_contraido: { p: 29.41, s: 2.37, d: 1, label: "Brazo contraído" },
  antebrazo: { p: 25.13, s: 1.41, d: 1, label: "Antebrazo" },
  torax_c: { p: 87.86, s: 5.18, d: 1, label: "Tórax" },
  cintura: { p: 71.91, s: 4.45, d: 1, label: "Cintura" },
  cadera: { p: 94.67, s: 5.58, d: 1, label: "Cadera" },
  muslo: { p: 55.82, s: 4.23, d: 1, label: "Muslo medio" },
  pantorrilla: { p: 35.25, s: 2.3, d: 1, label: "Pantorrilla" },
  biacromial: { p: 38.04, s: 1.92, d: 1, label: "Biacromial" },
  biiliocrestal: { p: 28.84, s: 1.75, d: 1, label: "Biiliocrestal" },
  torax_t: { p: 27.92, s: 1.74, d: 1, label: "Tórax transverso" },
  torax_ap: { p: 17.5, s: 1.38, d: 1, label: "Tórax anteroposterior" },
  humero: { p: 6.48, s: 0.35, d: 1, label: "Húmero" },
  femur: { p: 9.52, s: 0.48, d: 1, label: "Fémur" },
};

export const phantomZ = (value: number, talla: number, ph: { p: number; s: number; d: number }) => (value * (PH / talla) ** ph.d - ph.p) / ph.s;

/** Somatotipo de Heath-Carter: reusa la implementación de `clinical.ts` (brazo y pantorrilla corregidos con pliegue/10). */
export function heathCarter(x: { talla: number; peso: number; pt: number; pse: number; pspe: number; humero: number; femur: number; brazoContraido: number; pantorrilla: number; pliegPantorrilla: number }) {
  return somatotype({ heightCm: x.talla, weightKg: x.peso, triceps: x.pt, subscapular: x.pse, supraspinale: x.pspe, calfSkinfold: x.pliegPantorrilla, humerus: x.humero, femur: x.femur, armFlexed: x.brazoContraido, calf: x.pantorrilla });
}
export { somatotypeLabel };

/** Fraccionamiento en 5 componentes (Kerr, 1988). Masas en kg. */
export function kerr5(x: {
  sex: Sex; peso: number; talla: number; pt: number; pse: number; pspe: number; pab: number; pmu: number; ppa: number;
  pb: number; antebrazo: number; muslo: number; pantorrilla: number; torax: number; cintura: number; toraxT: number; toraxAp: number;
  cefalico: number; biacromial: number; biiliocrestal: number; humero: number; femur: number;
}) {
  const k = PH / x.talla, toMass = (z: number, p: number, s: number) => (z * s + p) / k ** 3;
  const sa = ((x.sex === "M" ? 68.308 : 73.074) * x.peso ** 0.425 * x.talla ** 0.725) / 10000;
  const piel = sa * (x.sex === "M" ? 2.07 : 1.96) * 1.05;
  const zAd = ((x.pt + x.pse + x.pspe + x.pab + x.pmu + x.ppa) * k - 116.41) / 34.79;
  const zMu = ((corr(x.pb, x.pt) + x.antebrazo + corr(x.muslo, x.pmu) + corr(x.pantorrilla, x.ppa) + corr(x.torax, x.pse)) * k - 207.21) / 13.74;
  const zRe = ((corr(x.cintura, x.pab) + x.toraxT + x.toraxAp) * k - 109.35) / 7.08;
  const zHead = (x.cefalico - 56) / 1.44;
  const zBody = ((x.biacromial + x.biiliocrestal + 2 * x.humero + 2 * x.femur) * k - 98.88) / 5.33;
  const adiposa = toMass(zAd, 25.6, 5.85), muscular = toMass(zMu, 25.55, 2.99), residual = toMass(zRe, 6.1, 1.24);
  const osea = zHead * 0.18 + 1.2 + toMass(zBody, 6.7, 1.34);
  const total = piel + adiposa + muscular + residual + osea;
  return { piel: r(piel, 2), adiposa: r(adiposa, 2), muscular: r(muscular, 2), residual: r(residual, 2), osea: r(osea, 2), total: r(total, 2), diferenciaPct: r(((total - x.peso) / x.peso) * 100) };
}

/** Rango de ganancia de peso gestacional (IOM 2009) por IMC pregestacional: [total min, max, kg/sem min, max]. */
export function iomGain(bmiPre: number): [number, number, number, number, string] {
  if (bmiPre < 18.5) return [12.5, 18, 0.44, 0.58, "bajo peso"];
  if (bmiPre < 25) return [11.5, 16, 0.35, 0.5, "peso normal"];
  if (bmiPre < 30) return [7, 11.5, 0.23, 0.33, "sobrepeso"];
  return [5, 9, 0.17, 0.27, "obesidad"];
}
export function expectedGain(bmiPre: number, weeks: number): [number, number] {
  const [, , lo, hi] = iomGain(bmiPre);
  if (weeks <= 13) return [r((0.5 * weeks) / 13), r((2 * weeks) / 13)];
  return [r(0.5 + (weeks - 13) * lo), r(2 + (weeks - 13) * hi)];
}

const yes = (v: V, k: InputKey) => v.has(k) && v.n(k) === 1;
const SIX: InputKey[] = ["pt", "pse", "pspe", "pab", "pmu", "ppa"];

export const SPECIALTY_FORMULAS: FormulaDef[] = [
  // ───────── Deportiva (ISAK)
  {
    id: "somatotipo", category: "deporte", label: "Somatotipo antropométrico", source: "Heath y Carter, 1967; Carter, 2002 (ISAK)",
    inputs: ["peso", "talla", "pt", "pse", "pspe", "humero", "femur", "pb_contraido", "pantorrilla", "ppa"],
    compute: (v) => {
      const s = heathCarter({ talla: v.n("talla"), peso: v.n("peso"), pt: v.n("pt"), pse: v.n("pse"), pspe: v.n("pspe"), humero: v.n("humero"), femur: v.n("femur"), brazoContraido: v.n("pb_contraido"), pantorrilla: v.n("pantorrilla"), pliegPantorrilla: v.n("ppa") });
      return {
        value: s.meso, unit: "", display: `${f(s.endo)} – ${f(s.meso)} – ${f(s.ecto)}`, interpretation: s.label, tone: "normal",
        formula: `Endo = −0.7182 + 0.1451X − 0.00068X² + 0.0000014X³ (X = Σ3 pliegues × 170.18/talla); Meso = 0.858·húmero + 0.601·fémur + 0.188·(brazo − PT/10) + 0.161·(pantorrilla − PPa/10) − 0.131·talla + 4.5; Ecto por IP = ${f(s.hwr, 2)}`,
        extra: [{ label: "Somatocarta (X, Y)", value: `(${f(s.x)}, ${f(s.y)})` }, { label: "Índice ponderal", value: f(s.hwr, 2) }],
      };
    },
  },
  {
    id: "kerr_5c", category: "deporte", label: "Fraccionamiento en 5 componentes", source: "Kerr, 1988 (ISAK)",
    inputs: ["sexo", "peso", "talla", "pt", "pse", "pspe", "pab", "pmu", "ppa", "pb", "antebrazo", "muslo", "pantorrilla", "torax_c", "cintura", "torax_t", "torax_ap", "cefalico", "biacromial", "biiliocrestal", "humero", "femur"],
    compute: (v) => {
      const k = kerr5({ sex: v.sex, peso: v.n("peso"), talla: v.n("talla"), pt: v.n("pt"), pse: v.n("pse"), pspe: v.n("pspe"), pab: v.n("pab"), pmu: v.n("pmu"), ppa: v.n("ppa"), pb: v.n("pb"), antebrazo: v.n("antebrazo"), muslo: v.n("muslo"), pantorrilla: v.n("pantorrilla"), torax: v.n("torax_c"), cintura: v.n("cintura"), toraxT: v.n("torax_t"), toraxAp: v.n("torax_ap"), cefalico: v.n("cefalico"), biacromial: v.n("biacromial"), biiliocrestal: v.n("biiliocrestal"), humero: v.n("humero"), femur: v.n("femur") });
      const pct = (x: number) => `${f(x, 1)} kg (${f((x / v.n("peso")) * 100)} %)`;
      const ok = Math.abs(k.diferenciaPct) <= 5;
      return {
        value: k.muscular, unit: "kg músculo", interpretation: ok ? "Suma de masas coherente con el peso (±5 %)" : "La suma difiere > 5 % del peso: revisa las medidas", tone: ok ? "normal" : "limite",
        formula: "Masa = (Z × s + p) ÷ (170.18 / talla)³ por componente; piel = superficie corporal × grosor × 1.05",
        extra: [{ label: "Adiposa", value: pct(k.adiposa) }, { label: "Muscular", value: pct(k.muscular) }, { label: "Ósea", value: pct(k.osea) }, { label: "Residual", value: pct(k.residual) }, { label: "Piel", value: pct(k.piel) }, { label: "Suma vs peso real", value: `${f(k.total)} kg (${k.diferenciaPct > 0 ? "+" : ""}${f(k.diferenciaPct)} %)` }],
      };
    },
  },
  {
    id: "phantom_z", category: "deporte", label: "Proporcionalidad: puntajes Z Phantom", source: "Ross y Wilson, 1974",
    inputs: ["talla", "pt", "pse", "pspe", "pab", "pmu", "ppa"],
    optional: ["peso", "talla_sentado", "pbi", "psi", "pb", "pb_contraido", "antebrazo", "torax_c", "cintura", "cadera", "muslo", "pantorrilla", "biacromial", "biiliocrestal", "torax_t", "torax_ap", "humero", "femur"],
    compute: (v) => {
      const t = v.n("talla");
      const zs = (Object.keys(PHANTOM) as InputKey[]).filter((k) => v.has(k)).map((k) => ({ label: PHANTOM[k]!.label, z: phantomZ(v.n(k), t, PHANTOM[k]!) }));
      const zAd = (sum(v, SIX) * (PH / t) - 116.41) / 34.79;
      return {
        value: r(zAd, 2), unit: "Z adiposidad", interpretation: zAd < -1 ? "Adiposidad baja respecto al Phantom" : zAd > 1 ? "Adiposidad alta respecto al Phantom" : "Adiposidad cercana al Phantom", tone: zAd > 1 ? "limite" : "normal",
        formula: "Z = [valor × (170.18 / talla)^d − p] ÷ s",
        extra: zs.map((x) => ({ label: x.label, value: `${x.z >= 0 ? "+" : ""}${f(x.z, 2)}` })),
      };
    },
  },
  {
    id: "grasa_yuhasz", category: "deporte", label: "% de grasa por 6 pliegues (Yuhasz)", source: "Yuhasz, 1974; modificación de Carter, 1982", inputs: ["sexo", ...SIX], optional: ["peso"],
    compute: (v) => {
      const s = sum(v, SIX), g = v.sex === "M" ? 0.1051 * s + 2.585 : 0.1548 * s + 3.58;
      return { value: r(g), unit: "%", formula: `${v.sex === "M" ? "0.1051" : "0.1548"} × Σ6 (${f(s)} mm) + ${v.sex === "M" ? "2.585" : "3.580"}`, extra: v.has("peso") ? [{ label: "Masa grasa", value: `${f((v.n("peso") * g) / 100)} kg` }] : [] };
    },
  },
  {
    id: "grasa_faulkner", category: "deporte", label: "% de grasa por 4 pliegues (Faulkner)", source: "Faulkner, 1968", inputs: ["pt", "pse", "psi", "pab"], optional: ["peso"],
    compute: (v) => {
      const s = sum(v, ["pt", "pse", "psi", "pab"]), g = 0.153 * s + 5.783;
      return { value: r(g), unit: "%", formula: `0.153 × (${f(s)} mm) + 5.783`, extra: v.has("peso") ? [{ label: "Masa grasa", value: `${f((v.n("peso") * g) / 100)} kg` }] : [] };
    },
  },
  {
    id: "suma_6_pliegues", category: "deporte", label: "Sumatoria de 6 pliegues", source: "ISAK", inputs: SIX, optional: ["talla"],
    compute: (v) => {
      const s = sum(v, SIX);
      return { value: r(s), unit: "mm", formula: "tríceps + subescapular + supraespinal + abdominal + muslo + pantorrilla", notes: ["El indicador más confiable para seguir la adiposidad de un deportista: compáralo contra sí mismo."], extra: v.has("talla") ? [{ label: "Ajustada a 170.18 cm", value: `${f(s * (PH / v.n("talla")))} mm` }] : [] };
    },
  },
  {
    id: "suma_8_pliegues", category: "deporte", label: "Sumatoria de 8 pliegues", source: "ISAK", inputs: [...SIX, "pbi", "psi"],
    compute: (v) => { const s = sum(v, [...SIX, "pbi", "psi"]); return { value: r(s), unit: "mm", formula: "Σ6 + bíceps + cresta ilíaca" }; },
  },
  {
    id: "masa_muscular_lee", category: "deporte", label: "Masa muscular esquelética (Lee)", source: "Lee y colaboradores, 2000", inputs: ["sexo", "edad", "talla", "pb", "pt", "muslo", "pmu", "pantorrilla", "ppa"], optional: ["peso"],
    compute: (v) => {
      const [a, t, c] = [corr(v.n("pb"), v.n("pt")), corr(v.n("muslo"), v.n("pmu")), corr(v.n("pantorrilla"), v.n("ppa"))];
      const mm = (v.n("talla") / 100) * (0.00744 * a ** 2 + 0.00088 * t ** 2 + 0.00441 * c ** 2) + 2.4 * (v.sex === "M" ? 1 : 0) - 0.048 * v.n("edad") + 7.8;
      return { value: r(mm), unit: "kg", formula: `talla (m) × (0.00744 × ${f(a)}² + 0.00088 × ${f(t)}² + 0.00441 × ${f(c)}²) + 2.4 × sexo − 0.048 × edad + 7.8`, extra: v.has("peso") ? [{ label: "% del peso", value: `${f((mm / v.n("peso")) * 100)} %` }] : [] };
    },
  },
  {
    id: "tasa_sudoracion", category: "deporte", label: "Tasa de sudoración e hidratación", source: "ACSM, 2007 (reposición de líquidos)", inputs: ["peso_pre", "peso_post", "duracion_h"], optional: ["liquido_ingerido", "orina"],
    compute: (v) => {
      const ing = v.has("liquido_ingerido") ? v.n("liquido_ingerido") : 0, ori = v.has("orina") ? v.n("orina") : 0;
      const loss = v.n("peso_pre") - v.n("peso_post"), rate = (loss + ing - ori) / v.n("duracion_h"), deh = (loss / v.n("peso_pre")) * 100;
      const [label, tone]: [string, Tone] = deh < 1 ? ["Hidratación adecuada", "normal"] : deh < 2 ? ["Deshidratación leve", "limite"] : ["Deshidratación > 2 %: afecta el rendimiento", "alto"];
      return { value: r(rate, 2), unit: "L/h", interpretation: label, tone, formula: `(${f(loss, 2)} kg + ${f(ing, 2)} L − ${f(ori, 2)} L) ÷ ${f(v.n("duracion_h"), 2)} h`, extra: [{ label: "Pérdida de peso", value: `${f(deh)} %` }, { label: "Reponer después", value: `${f(loss * 1.5, 1)} L (150 % de lo perdido)` }] };
    },
  },
  {
    id: "hc_entrenamiento", category: "deporte", label: "Hidratos de carbono y proteína según carga de entrenamiento", source: "ACSM, Academy of Nutrition and Dietetics y Dietitians of Canada, 2016", inputs: ["peso", "carga_entrenamiento"],
    compute: (v) => {
      const R: Record<string, [number, number, string]> = { ligera: [3, 5, "Baja intensidad o habilidad"], moderada: [5, 7, "~1 h/día de intensidad moderada"], alta: [6, 10, "1–3 h/día de intensidad moderada a alta"], muy_alta: [8, 12, "> 4–5 h/día de intensidad moderada a alta"] };
      const [lo, hi, d] = R[v.s("carga_entrenamiento")] ?? R.moderada, p = v.n("peso");
      return { value: Math.round(((lo + hi) / 2) * p), unit: "g HC/día", display: `${Math.round(lo * p)}–${Math.round(hi * p)} g HC/día`, interpretation: d, tone: "normal", formula: `${f(p)} kg × ${lo}–${hi} g/kg`, extra: [{ label: "Proteína", value: `${Math.round(1.2 * p)}–${Math.round(2 * p)} g/día (1.2–2.0 g/kg)` }, { label: "Grasa", value: "20–35 % de la energía" }] };
    },
  },

  // ───────── Clínica
  {
    id: "nrs_2002", category: "riesgo", label: "NRS-2002: tamizaje de riesgo nutricio hospitalario", source: "Kondrup, ESPEN 2003", inputs: ["edad", "nrs_estado", "nrs_severidad"],
    compute: (v) => {
      const a = v.n("edad") >= 70 ? 1 : 0, s = v.n("nrs_estado") + v.n("nrs_severidad") + a;
      return { value: s, unit: "puntos", interpretation: s >= 3 ? "En riesgo nutricio: iniciar plan de soporte" : "Sin riesgo: repetir semanalmente", tone: s >= 3 ? "alto" : "normal", formula: `estado nutricio ${v.n("nrs_estado")} + severidad ${v.n("nrs_severidad")} + edad ≥ 70 → ${a}` };
    },
  },
  {
    id: "glim", category: "riesgo", label: "GLIM: diagnóstico de desnutrición", source: "Cederholm, ESPEN/ASPEN 2019", inputs: ["edad", "peso", "talla", "glim_perdida", "glim_musculo", "glim_ingesta", "glim_inflamacion"],
    compute: (v) => {
      const bmi = v.n("peso") / (v.n("talla") / 100) ** 2, old = v.n("edad") >= 70;
      const bmiSev = bmi < (old ? 20 : 18.5) ? 2 : bmi < (old ? 22 : 20) ? 1 : 0;
      const pheno = Math.max(v.n("glim_perdida"), v.n("glim_musculo"), bmiSev), etio = v.n("glim_ingesta") + v.n("glim_inflamacion");
      const dx = pheno > 0 && etio > 0;
      return {
        value: dx ? pheno : 0, unit: "etapa", interpretation: dx ? (pheno === 2 ? "Desnutrición severa (etapa 2)" : "Desnutrición moderada (etapa 1)") : pheno > 0 ? "Criterio fenotípico sin etiológico: no cumple GLIM" : "No cumple criterios de desnutrición", tone: dx ? "alto" : pheno ? "limite" : "normal",
        formula: `Fenotípico (pérdida ${v.n("glim_perdida")}, IMC ${f(bmi)} → ${bmiSev}, músculo ${v.n("glim_musculo")}) + etiológico (ingesta ${v.n("glim_ingesta")}, inflamación ${v.n("glim_inflamacion")})`,
        notes: ["Requiere tamizaje positivo previo (NRS-2002, MUST o MNA)."],
      };
    },
  },
  {
    id: "realimentacion", category: "riesgo", label: "Riesgo de síndrome de realimentación", source: "NICE CG32, 2006", inputs: ["peso", "talla", "dias_sin_ingesta", "electrolitos_bajos", "antecedentes_riesgo"], optional: ["peso_anterior"],
    compute: (v) => {
      const bmi = v.n("peso") / (v.n("talla") / 100) ** 2, loss = v.has("peso_anterior") ? ((v.n("peso_anterior") - v.n("peso")) / v.n("peso_anterior")) * 100 : 0, d = v.n("dias_sin_ingesta");
      const major = [bmi < 16, loss > 15, d > 10, yes(v, "electrolitos_bajos")].filter(Boolean).length;
      const minor = [bmi < 18.5, loss > 10, d > 5, yes(v, "antecedentes_riesgo")].filter(Boolean).length;
      const high = major >= 1 || minor >= 2;
      return {
        value: high ? 1 : 0, unit: "", display: high ? "Alto riesgo" : "Sin alto riesgo", interpretation: high ? "Iniciar con ≤ 10 kcal/kg/día (5 si es extremo), aumentar lento en 4–7 días, tiamina y vigilar K, P y Mg" : "Progresar el aporte con vigilancia habitual", tone: high ? "alto" : "normal",
        formula: `Criterios mayores ${major} (IMC < 16, pérdida > 15 %, > 10 días sin comer, electrolitos bajos); menores ${minor} (IMC < 18.5, pérdida > 10 %, > 5 días, alcohol/insulina/quimioterapia/diuréticos)`,
      };
    },
  },

  // ───────── Pediatría y materno
  ...([
    ["zscore_imc_edad", "imc_edad", "IMC", "kg/m²"],
    ["zscore_peso_edad", "peso_edad", "peso", "kg"],
    ["zscore_talla_edad", "talla_edad", "talla", "cm"],
    ["zscore_pc_edad", "pc_edad", "cefalico", "cm"],
  ] as [string, Indicator, InputKey | "IMC", string][]).map(([id, ind, key, unit]): FormulaDef => ({
    id, category: "materno", label: `${INDICATOR_LABEL[ind]} (puntaje Z OMS)`, source: "OMS 2006 (0–5 años) y 2007 (5–19 años)",
    inputs: key === "IMC" ? ["sexo", "edad_meses", "peso", "talla"] : ["sexo", "edad_meses", key], ages: [0, 19],
    compute: (v) => {
      const x = key === "IMC" ? v.n("peso") / (v.n("talla") / 100) ** 2 : v.n(key);
      const z = zscore(ind, v.sex, v.n("edad_meses"), x);
      if (z == null) return null;
      const i = interpret(ind, z, v.n("edad_meses"));
      return { value: z, unit: "DE", display: `${z > 0 ? "+" : ""}${f(z, 2)} DE`, interpretation: i.label, tone: i.tone, formula: `Z = ((X/M)^L − 1) ÷ (L·S) con X = ${f(x, 1)} ${unit} a los ${f(v.n("edad_meses"), 1)} meses`, extra: [{ label: "Percentil", value: `${f(percentile(z), 1)}` }] };
    },
  })),
  {
    id: "zscore_peso_talla", category: "materno", label: "Peso para la talla (puntaje Z OMS)", source: "OMS 2006 (menores de 5 años)", inputs: ["sexo", "edad_meses", "peso", "talla"], ages: [0, 5],
    compute: (v) => {
      // Menores de 2 años: longitud acostada; de 2 a 5: talla de pie (la OMS resta 0.7 cm si se midió acostado)
      const ind: Indicator = v.n("edad_meses") < 24 ? "peso_longitud" : "peso_talla";
      const z = zscore(ind, v.sex, Math.round(v.n("talla") * 2) / 2, v.n("peso"));
      if (z == null) return null;
      const i = interpret("peso_talla", z, v.n("edad_meses"));
      return { value: z, unit: "DE", display: `${z > 0 ? "+" : ""}${f(z, 2)} DE`, interpretation: i.label, tone: i.tone, formula: `${INDICATOR_LABEL[ind]}: ${f(v.n("peso"), 1)} kg a ${f(v.n("talla"), 1)} cm`, extra: [{ label: "Percentil", value: f(percentile(z), 1) }] };
    },
  },
  {
    id: "grasa_slaughter", category: "materno", label: "% de grasa en niños y adolescentes (Slaughter)", source: "Slaughter, 1988", inputs: ["sexo", "edad", "pt", "ppa"], ages: [8, 18],
    compute: (v) => { const s = v.n("pt") + v.n("ppa"), g = v.sex === "M" ? 0.735 * s + 1 : 0.61 * s + 5.1; return { value: r(g), unit: "%", formula: `${v.sex === "M" ? "0.735" : "0.610"} × (${f(s)} mm) + ${v.sex === "M" ? "1.0" : "5.1"}` }; },
  },
  {
    id: "ganancia_gestacional", category: "materno", label: "Ganancia de peso gestacional", source: "Institute of Medicine, 2009", inputs: ["peso_pregestacional", "talla", "semanas_gestacion", "peso"],
    compute: (v) => {
      const bmi = v.n("peso_pregestacional") / (v.n("talla") / 100) ** 2, [tlo, thi, wlo, whi, cat] = iomGain(bmi), w = v.n("semanas_gestacion");
      const [elo, ehi] = expectedGain(bmi, w), g = v.n("peso") - v.n("peso_pregestacional");
      const [label, tone]: [string, Tone] = g < elo ? ["Ganancia menor a la esperada", "limite"] : g > ehi ? ["Ganancia mayor a la esperada", "alto"] : ["Ganancia adecuada para la semana", "normal"];
      return { value: r(g), unit: "kg ganados", interpretation: label, tone, formula: `${f(v.n("peso"))} − ${f(v.n("peso_pregestacional"))} kg; esperado a la semana ${w}: ${f(elo)}–${f(ehi)} kg`, extra: [{ label: "IMC pregestacional", value: `${f(bmi)} (${cat})` }, { label: "Meta total", value: `${tlo}–${thi} kg` }, { label: "2.º y 3.er trimestre", value: `${wlo}–${whi} kg/semana` }] };
    },
  },
  {
    id: "energia_embarazo", category: "materno", label: "Energía adicional en embarazo y lactancia", source: "Institute of Medicine, 2005", inputs: ["etapa_materna"], optional: ["get_base"],
    compute: (v) => {
      const E: Record<string, [number, string]> = { t1: [0, "1.er trimestre"], t2: [340, "2.º trimestre"], t3: [452, "3.er trimestre"], l1: [330, "Lactancia 0–6 meses (+500 − 170 de movilización de reservas)"], l2: [400, "Lactancia 7–12 meses"] };
      const [add, d] = E[v.s("etapa_materna")] ?? E.t1;
      return { value: add, unit: "kcal/día extra", interpretation: d, tone: "normal", formula: `${d}: +${add} kcal`, extra: v.has("get_base") ? [{ label: "Requerimiento total", value: `${Math.round(v.n("get_base") + add)} kcal/día` }] : [], notes: ["Proteína: +25 g/día en el 2.º y 3.er trimestre y en lactancia (1.1 g/kg/día)."] };
    },
  },
  {
    id: "mna_sf", category: "riesgo", label: "MNA-SF: tamizaje en adulto mayor", source: "Kaiser, 2009 (Nestlé Nutrition Institute)", inputs: ["mna_ingesta", "mna_peso", "mna_movilidad", "mna_estres", "mna_neuro"], optional: ["peso", "talla", "pantorrilla"], ages: [60, 120],
    compute: (v): FormulaResult | null => {
      let f6: number, how: string;
      if (v.has("peso") && v.has("talla")) { const b = v.n("peso") / (v.n("talla") / 100) ** 2; f6 = b < 19 ? 0 : b < 21 ? 1 : b < 23 ? 2 : 3; how = `IMC ${f(b)}`; }
      else if (v.has("pantorrilla")) { f6 = v.n("pantorrilla") < 31 ? 0 : 3; how = `pantorrilla ${f(v.n("pantorrilla"))} cm`; }
      else return null;
      const s = v.n("mna_ingesta") + v.n("mna_peso") + v.n("mna_movilidad") + v.n("mna_estres") + v.n("mna_neuro") + f6;
      const [label, tone]: [string, Tone] = s >= 12 ? ["Estado nutricional normal", "normal"] : s >= 8 ? ["Riesgo de desnutrición", "limite"] : ["Desnutrición", "alto"];
      return { value: s, unit: "puntos (de 14)", interpretation: label, tone, formula: `A ${v.n("mna_ingesta")} + B ${v.n("mna_peso")} + C ${v.n("mna_movilidad")} + D ${v.n("mna_estres")} + E ${v.n("mna_neuro")} + F (${how}) ${f6}` };
    },
  },
];
