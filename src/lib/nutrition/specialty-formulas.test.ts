import { describe, expect, it } from "vitest";
import { runFormula } from "./registry";
import { expectedGain, heathCarter, kerr5, phantomZ, PHANTOM, somatotypeLabel } from "./specialty-formulas";
import { activeSpecialties, finalValue, needsThirdTake, parseTakes, technicalError, visibleMeasures } from "../specialties";

describe("deportiva", () => {
  it("el Phantom tiene Z = 0 en sus propios valores", () => {
    expect(phantomZ(PHANTOM.pt!.p, 170.18, PHANTOM.pt!)).toBeCloseTo(0, 6);
    expect(phantomZ(64.58, 170.18, PHANTOM.peso!)).toBeCloseTo(0, 6);
  });

  it("somatotipo de un varón atlético cae en mesomorfo", () => {
    const s = heathCarter({ talla: 178, peso: 75, pt: 8, pse: 9, pspe: 6, humero: 7.0, femur: 9.8, brazoContraido: 35, pantorrilla: 38, pliegPantorrilla: 6 });
    // Endomorfia: X = 23 × 170.18/178 = 21.99 → −0.7182 + 3.191 − 0.329 + 0.015 ≈ 2.16
    expect(s.endo).toBeCloseTo(2.2, 1);
    expect(s.meso).toBeGreaterThan(s.endo);
    expect(s.meso).toBeGreaterThan(s.ecto);
    // IP = 178 / ∛75 = 42.15 → ecto = 0.732 × 42.15 − 28.58 = 2.27
    expect(s.ecto).toBeCloseTo(2.3, 1);
    expect(somatotypeLabel(s.endo, s.meso, s.ecto)).toMatch(/^Mesomorfo/);
  });

  it("Kerr: la suma de masas queda cerca del peso real en un adulto típico", () => {
    const k = kerr5({ sex: "M", peso: 75, talla: 178, pt: 9, pse: 10, pspe: 7, pab: 12, pmu: 11, ppa: 7, pb: 31, antebrazo: 27.5, muslo: 55, pantorrilla: 37.5, torax: 98, cintura: 80, toraxT: 29.5, toraxAp: 19.5, cefalico: 57, biacromial: 40.5, biiliocrestal: 28.5, humero: 7, femur: 9.8 });
    expect(Math.abs(k.diferenciaPct)).toBeLessThan(8);
    expect(k.muscular).toBeGreaterThan(k.adiposa);
  });

  it("Yuhasz y tasa de sudoración", () => {
    const y = runFormula("grasa_yuhasz", { sexo: "M", pt: 10, pse: 10, pspe: 10, pab: 10, pmu: 10, ppa: 10 });
    expect(y.result?.value).toBeCloseTo(0.1051 * 60 + 2.585, 1);
    const sw = runFormula("tasa_sudoracion", { peso_pre: 70, peso_post: 69, duracion_h: 1, liquido_ingerido: 0.5 });
    expect(sw.result?.value).toBeCloseTo(1.5, 2);
    expect(sw.result?.interpretation).toMatch(/leve/);
  });
});

describe("clínica", () => {
  it("NRS-2002 suma un punto por edad ≥ 70", () => {
    expect(runFormula("nrs_2002", { edad: 75, nrs_estado: 1, nrs_severidad: 1 }).result?.value).toBe(3);
    expect(runFormula("nrs_2002", { edad: 40, nrs_estado: 1, nrs_severidad: 1 }).result?.value).toBe(2);
  });

  it("GLIM exige un criterio fenotípico y uno etiológico", () => {
    const base = { edad: 50, peso: 70, talla: 170, glim_musculo: 0, glim_ingesta: 0, glim_inflamacion: 0 };
    expect(runFormula("glim", { ...base, glim_perdida: 2 }).result?.value).toBe(0);
    expect(runFormula("glim", { ...base, glim_perdida: 2, glim_inflamacion: 1 }).result?.value).toBe(2);
    // IMC 17.3 en < 70 años es fenotipo severo
    expect(runFormula("glim", { ...base, peso: 50, glim_perdida: 0, glim_ingesta: 1 }).result?.value).toBe(2);
  });

  it("realimentación: un criterio mayor basta", () => {
    expect(runFormula("realimentacion", { peso: 42, talla: 165, dias_sin_ingesta: 0, electrolitos_bajos: 0, antecedentes_riesgo: 0 }).result?.value).toBe(1);
    expect(runFormula("realimentacion", { peso: 60, talla: 165, dias_sin_ingesta: 6, electrolitos_bajos: 0, antecedentes_riesgo: 0 }).result?.value).toBe(0);
  });
});

describe("materno", () => {
  it("ganancia gestacional esperada (IOM)", () => {
    expect(expectedGain(22, 13)).toEqual([0.5, 2]);
    expect(expectedGain(22, 23)).toEqual([4, 7]);
    const g = runFormula("ganancia_gestacional", { peso_pregestacional: 60, talla: 165, semanas_gestacion: 23, peso: 66 });
    expect(g.result?.interpretation).toMatch(/adecuada/);
  });

  it("MNA-SF usa pantorrilla si no hay IMC", () => {
    const r = runFormula("mna_sf", { mna_ingesta: 2, mna_peso: 3, mna_movilidad: 2, mna_estres: 2, mna_neuro: 2, pantorrilla: 33 });
    expect(r.result?.value).toBe(14);
  });
});

describe("especialidades y tomas ISAK", () => {
  it("sin especialidades elegidas se ve todo", () => {
    expect(activeSpecialties(null)).toBeNull();
    expect(visibleMeasures(null).length).toBe(visibleMeasures(["general", "deportiva", "clinica", "pediatria_materno"], new Set(), true).length);
  });

  it("general ve menos medidas que deportiva y se suman las del paciente", () => {
    const g = visibleMeasures(["general"]).length, d = visibleMeasures(["deportiva"]).length;
    expect(g).toBeLessThan(d);
    expect(activeSpecialties(["general"], "deportiva")).toEqual(["general", "deportiva"]);
    // Una medida ya capturada nunca se oculta
    expect(visibleMeasures(["general"], new Set(["d.femur"])).some((m) => m.key === "femur")).toBe(true);
  });

  it("tomas repetidas: media de 2, mediana de 3, ETM", () => {
    expect(parseTakes("12,1 12.5")).toEqual([12.1, 12.5]);
    expect(finalValue([12.1, 12.5])).toBe(12.3);
    expect(finalValue([12.1, 13, 12.4])).toBe(12.4);
    expect(needsThirdTake("s", [10, 11])).toBe(true);
    expect(needsThirdTake("c", [30, 30.2])).toBe(false);
    expect(technicalError([[10, 10.4]])?.pct).toBeCloseTo(2.8, 1);
  });
});
