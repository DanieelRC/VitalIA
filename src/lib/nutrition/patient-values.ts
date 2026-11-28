// Arma los datos de la «Evaluación completa» a partir del expediente: perfil, última antropometría, peso habitual,
// peso de hace ~3 meses y últimos laboratorios. Lo que no exista se queda vacío (la fórmula no se calcula).
import { ageFromBirthDate } from "./anthropometry";
import { ageInMonths } from "./who";
import type { InputKey, Values } from "./registry";

type Anthro = { measured_at: string; weight_kg: number | null; height_cm: number | null; circumferences?: Record<string, number> | null; skinfolds?: Record<string, number> | null; diameters?: Record<string, number> | null; bia?: Record<string, number> | null; lengths?: Record<string, number> | null };
type Patient = { sex: "M" | "F" | null; birth_date: string | null; lifestyle?: Record<string, unknown> | null };
type WeightPoint = { date: string; kg: number };

const num = (x: unknown) => (typeof x === "number" ? x : typeof x === "string" && x.trim() ? Number(x.replace(",", ".")) : NaN);

export function patientValues(p: Patient, latest: Anthro | null, history: WeightPoint[], labs: Record<string, number> | null): { values: Values; source: Partial<Record<InputKey, string>> } {
  const values: Values = {};
  const source: Partial<Record<InputKey, string>> = {};
  const set = (k: InputKey, v: number | string | undefined, from: string) => {
    if (v === undefined || (typeof v === "number" && !Number.isFinite(v))) return;
    values[k] = typeof v === "number" ? Math.round(v * 100) / 100 : v;
    source[k] = from;
  };

  if (p.sex) set("sexo", p.sex, "perfil");
  if (p.birth_date) {
    const at = latest ? new Date(latest.measured_at) : new Date();
    set("edad", ageFromBirthDate(p.birth_date, at), "perfil");
    const months = ageInMonths(p.birth_date, at);
    if (months < 228) set("edad_meses", Math.round(months * 10) / 10, "perfil");
  }
  if (latest) {
    const at = `medición del ${latest.measured_at}`;
    set("peso", num(latest.weight_kg), at);
    set("talla", num(latest.height_cm), at);
    const c = latest.circumferences ?? {}, s = latest.skinfolds ?? {}, d = latest.diameters ?? {};
    set("cintura", num(c.cintura), at); set("cadera", num(c.cadera), at); set("pb", num(c.brazo), at);
    set("pantorrilla", num(c.pantorrilla), at); set("muslo", num(c.muslo), at); set("muneca", num(c.muneca), at);
    set("pt", num(s.triceps), at); set("pse", num(s.subescapular), at); set("pbi", num(s.biceps), at);
    set("psi", num(s.suprailiaco), at); set("pspe", num(s.supraespinal), at);
    if (Number.isFinite(num(d.codo))) set("codo", num(d.codo) * 10, at); // se guarda en cm
    // Perfil ISAK y medidas indirectas
    set("pb_contraido", num(c.brazo_contraido), at); set("antebrazo", num(c.antebrazo), at); set("torax_c", num(c.torax), at); set("cefalico", num(c.cabeza), at);
    set("pab", num(s.abdominal), at); set("pmu", num(s.muslo), at); set("ppa", num(s.pantorrilla), at);
    set("biacromial", num(d.biacromial), at); set("biiliocrestal", num(d.biiliocrestal), at); set("torax_t", num(d.torax_transverso), at);
    set("torax_ap", num(d.torax_ap), at); set("humero", num(d.humero), at); set("femur", num(d.femur), at);
    const l = latest.lengths ?? {};
    set("talla_sentado", num(l.talla_sentado), at); set("largo_pierna", num(l.altura_rodilla), at);
    set("hemienvergadura", num(l.hemienvergadura), at); set("rodilla_maleolo", num(l.rodilla_maleolo), at);
    if (Number.isFinite(num(latest.bia?.grasa_pct))) set("grasa_pct", num(latest.bia?.grasa_pct), at);
  }
  const ls = p.lifestyle ?? {};
  set("peso_habitual", num(ls.peso_habitual), "historia clínica");

  // Peso de hace 3 a 6 meses (para % de pérdida y MUST): el registro más cercano a 3 meses antes de la medición
  if (latest && history.length) {
    const ref = new Date(latest.measured_at).getTime(), target = ref - 91 * 864e5;
    const old = history.filter((h) => new Date(h.date).getTime() <= ref - 75 * 864e5 && new Date(h.date).getTime() >= ref - 190 * 864e5)
      .sort((a, b) => Math.abs(new Date(a.date).getTime() - target) - Math.abs(new Date(b.date).getTime() - target))[0];
    if (old) { set("peso_anterior", old.kg, `peso del ${old.date}`); set("periodo", "3m", "calculado"); }
  }
  if (labs) {
    if (Number.isFinite(labs.albumina)) set("albumina", labs.albumina, "laboratorios");
    if (Number.isFinite(labs.creatinina)) set("creatinina", labs.creatinina, "laboratorios");
  }
  return { values, source };
}
