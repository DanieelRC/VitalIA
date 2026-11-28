import { describe, expect, it } from "vitest";
import { evaluateAll, FORMULAS, INPUTS, runFormula, type Values } from "./registry";
import { basalEnergy } from "./energy";
import { frisanchoPercentile } from "./frisancho";

// Cada caso reproduce el ejemplo resuelto del Manual de fórmulas y tablas para la intervención nutriológica.
const val = (id: string, v: Values) => {
  const r = runFormula(id, v);
  if (!r.result) throw new Error(`${id}: ${r.error ?? `faltan ${r.missing?.join(", ")}`}`);
  return r.result;
};

describe("registro de fórmulas: ejemplos del manual", () => {
  it("peso teórico", () => {
    expect(val("peso_teorico_metlife", { talla: 170 }).value).toBe(65);
    expect(val("peso_teorico_hamwi", { sexo: "F", talla: 170, complexion: "1.1" }).value).toBeCloseTo(67.2, 1);
    expect(val("peso_teorico_lorentz_edad", { sexo: "M", talla: 175, edad: 30 }).value).toBeCloseTo(66.2, 0);
    expect(val("peso_ajustado", { peso: 91.3, talla: 170, peso_teorico: 70 }).value).toBe(75.3);
    expect(val("peso_amputacion", { peso_teorico: 58, amputacion: "5.9" }).value).toBe(54.6);
    expect(val("peso_edema", { peso: 57.6, edema: "3.5" }).value).toBe(54.1);
    expect(val("peso_chumlea", { sexo: "F", edad: 70, pb: 28.4, pse: 23.8, largo_pierna: 48.1, pantorrilla: 33.7 }).value).toBeCloseTo(51.1, 0);
  });

  it("porcentajes de peso y su interpretación", () => {
    expect(val("pct_peso_teorico", { peso: 50, talla: 170, peso_teorico: 65 }).interpretation).toBe("Desnutrición moderada");
    expect(val("pct_peso_habitual", { peso: 82, peso_habitual: 100 }).interpretation).toBe("Desnutrición moderada");
    const loss = val("pct_perdida_peso", { peso: 66, peso_anterior: 70, periodo: "1m" });
    expect(loss.value).toBe(5.7);
    expect(loss.interpretation).toContain("severa");
  });

  it("talla estimada y superficie corporal", () => {
    expect(val("talla_hemienvergadura", { sexo: "F", edad: 40, hemienvergadura: 75 }).value).toBeCloseTo(162.3, 1);
    expect(val("talla_hemienvergadura", { sexo: "F", edad: 65, hemienvergadura: 74.8 }).value).toBeCloseTo(161.1, 1);
    expect(val("talla_rodilla_maleolo", { sexo: "M", edad: 40, rodilla_maleolo: 45 }).value).toBe(165.4);
    expect(val("talla_rodilla", { sexo: "F", edad: 45, largo_pierna: 49 }).value).toBe(159.2);
    expect(val("talla_rodilla", { sexo: "F", edad: 65, largo_pierna: 48.1 }).value).toBe(154.5);
    const asc = val("superficie_corporal", { talla: 165, peso: 50 });
    expect(asc.value).toBe(1.51);
    expect(asc.extra?.[0].value).toBe("1.53 m²");
  });

  it("complexión", () => {
    expect(val("complexion_muneca", { sexo: "F", talla: 159, muneca: 14 }).interpretation).toBe("Pequeña");
    const elbow = val("complexion_codo", { sexo: "F", edad: 45, talla: 159, codo: 58 });
    expect(elbow.value).toBe(36.5);
    expect(elbow.interpretation).toBe("Pequeña");
  });

  it("distribución de grasa", () => {
    const icc = val("icc", { sexo: "F", cintura: 72.2, cadera: 111.5 });
    expect(icc.value).toBe(0.65);
    expect(icc.interpretation).toContain("Ginecoide");
    expect(val("icc", { sexo: "M", cintura: 93, cadera: 102 }).interpretation).toContain("riesgo bajo");
    expect(val("ice", { cintura: 93, talla: 168 }).interpretation).toBe("Con riesgo cardiometabólico");
    expect(val("grasa_intraabdominal", { edad: 45, cintura: 73 }).value).toBe(77.8);
  });

  it("composición corporal", () => {
    expect(val("agua_corporal", { sexo: "F", edad: 30, talla: 170, peso: 70.6 }).value).toBe(33.5);
    expect(val("agua_corporal", { sexo: "F", edad: 30, talla: 165, peso: 50 }).extra?.[0].value).toBe("30.8 L");
    expect(val("grasa_deurenberg", { sexo: "F", edad: 45, peso: 51.3, talla: 158.97 }).value).toBeCloseTo(29.3, 1);
    expect(val("grasa_garrow", { sexo: "M", peso: 74.5, talla: 168 }).value).toBeCloseTo(19.1, 0);
    const lean = val("grasa_lean", { sexo: "M", edad: 42, cintura: 93 });
    expect(lean.value).toBe(25.2);
    expect(lean.interpretation).toBe("Aceptable");
    expect(val("grasa_durnin", { sexo: "F", edad: 30, pbi: 10, pt: 14, pse: 17, psi: 15 }).value).toBeCloseTo(29.7, 1);
    expect(val("masa_muscular_poortmans", { sexo: "M", edad: 22, talla: 171, pb: 25.7, muslo: 52.5, pantorrilla: 31.5 }).value).toBeCloseTo(30.4, 1);
    expect(val("masa_muscular_creatinina", { creatinina_orina: 2160 }).value).toBe(29.6);
  });

  it("índices del brazo y percentiles de Frisancho", () => {
    const v = { sexo: "F", edad: 44, pb: 28.2, pt: 19 } as const;
    expect(val("amb", v).value).toBe(32.8);
    expect(val("amb", v).interpretation).toContain("Musculatura promedio");
    expect(val("agb", v).value).toBe(24);
    expect(val("pct_agb", v).value).toBe(37.9);
    expect(val("masa_muscular_heymsfield", { ...v, talla: 166 }).value).toBe(20.2);
    expect(val("suma_pliegues", { sexo: "M", edad: 52, pt: 25, pse: 21.5 }).interpretation).toContain("Exceso de grasa");
    expect(frisanchoPercentile("amb", 49.4, 20, "M").percentile).toBe(50);
    expect(frisanchoPercentile("amb", 30, 20, "M").band).toBe("< P5");
  });

  it("riesgo de nutrición", () => {
    expect(val("irn", { albumina: 4.1, peso: 95, peso_habitual: 100 }).value).toBeCloseTo(101.9, 1);
    expect(val("inp", { albumina: 4.8, pt: 14, transferrina: 250, reactividad: "2" }).value).toBeCloseTo(5.8, 1);
    const must = val("must", { peso: 50, talla: 165, peso_anterior: 54, enfermedad_aguda: "0" });
    expect(must.value).toBe(3); // IMC 18.4 → 2 + pérdida 7.4 % → 1
    expect(must.interpretation).toContain("Riesgo alto");
  });

  it("energía", () => {
    expect(val("get_iom", { sexo: "M", edad: 38, talla: 171, peso: 88.1, actividad_iom: "sedentaria" }).value).toBeCloseTo(2620, -1); // el manual trunca 2620.5
    expect(val("ireton_jones", { sexo: "M", edad: 38, peso: 88.1, ventilador: "0", obesidad: "1" }).value).toBeCloseTo(1804, -1); // 1804.5
    expect(val("vinken", { sexo: "F", edad: 55, talla: 160.3, peso: 56.2 }).extra?.[0].value).toBe("8.69 MJ/día");
    expect(basalEnergy("roza_shizgal", { sexo: "F", sex: "F", weightKg: 53.4, heightCm: 159, age: 45 } as never)).toBe(1239);
    expect(basalEnergy("schofield_talla", { sex: "F", weightKg: 53.4, heightCm: 159, age: 45 })).toBe(1280);
  });

  it("material de la asesora: Robinson, Hamwi ASPEN, Behnke, IMC del adulto mayor y función renal", () => {
    expect(val("peso_teorico_robinson", { sexo: "F", talla: 170 }).value).toBe(60.1);
    expect(val("peso_teorico_hamwi_aspen", { sexo: "M", talla: 175 }).value).toBe(75.5);
    expect(val("peso_teorico_hamwi_aspen", { sexo: "F", talla: 160 }).value).toBe(54);
    const c2 = val("composicion_2c", { peso: 70, grasa_pct: 30 });
    expect(c2.value).toBe(21);
    expect(c2.extra?.[0].value).toBe("49 kg");
    expect(val("imc", { peso: 54, talla: 160, edad: 70 }).interpretation).toBe("Peso insuficiente");
    expect(val("imc", { peso: 54, talla: 160, edad: 40 }).interpretation).toBe("Normal");
    expect(val("imc", { peso: 130, talla: 160, edad: 70 }).interpretation).toBe("Obesidad grado IV (extrema)");
    const ckd = val("tfg_ckd_epi", { sexo: "M", edad: 50, creatinina: 1 });
    expect(ckd.value).toBeCloseTo(87.4, 0);
    expect(ckd.interpretation).toContain("G2");
    expect(val("tfg_ckd_epi", { sexo: "F", edad: 60, creatinina: 0.7 }).value).toBeCloseTo(94.1, 0);
    expect(val("tfg_ckd_epi", { sexo: "M", edad: 50, creatinina: 1, raza_afro: "1" }).value).toBeCloseTo(101.3, 0);
    const bis = val("tfg_bis1", { sexo: "F", edad: 80, creatinina: 1 });
    expect(bis.value).toBeCloseTo(47.7, 0);
    expect(bis.interpretation).toContain("G3a");
    expect(evaluateAll({ sexo: "F", edad: 40, creatinina: 1 }).some((x) => x.def.id === "tfg_bis1")).toBe(false); // solo ≥ 70
  });

  it("valida datos y evalúa todo lo aplicable", () => {
    expect(runFormula("imc", { peso: 70 }).missing).toEqual(["talla"]);
    expect(runFormula("imc", { peso: 70, talla: 1.7 }).error).toContain("fuera de rango");
    const all = evaluateAll({ sexo: "F", edad: 44, peso: 60, talla: 160, cintura: 80, cadera: 100, pb: 28.2, pt: 19, pse: 15 });
    expect(all.map((x) => x.def.id)).toEqual(expect.arrayContaining(["imc", "icc", "amb", "agb", "grasa_deurenberg", "vinken"]));
    expect(all.some((x) => x.def.id === "peso_chumlea")).toBe(false); // solo ≥ 60 años
    for (const d of FORMULAS) for (const k of [...d.inputs, ...(d.optional ?? [])]) expect(INPUTS[k], `${d.id}.${k}`).toBeDefined();
  });
});
