import { describe, expect, it } from "vitest";
import { dayAdherence, enteral, parenteral, parenteralFromGoals, suggestGoals } from "./support";

describe("soporte enteral", () => {
  it("continua: volumen, velocidad, agua libre y progresión", () => {
    const e = enteral({ weightKg: 70, goals: { kcal: 1800, protein_g: 90, fluid_ml: 2100 }, type: "polimerica_hipercalorica", method: "continua", hours: 24, startRate: 20, stepRate: 20, stepHours: 8 });
    expect(e.volume_ml).toBe(1200);
    expect(e.rate_ml_h).toBe(50);
    expect(e.protein_g).toBe(72);
    expect(e.protein_gap_g).toBe(18);
    expect(e.free_water_ml).toBe(936);
    expect(e.flush_ml).toBe(1164);
    expect(e.steps.map((s) => s.rate)).toEqual([20, 40, 50]);
    expect(e.alerts.some((a) => /proteína/.test(a.text))).toBe(true);
  });

  it("bolo en yeyuno es una alerta grave", () => {
    const e = enteral({ weightKg: 60, goals: suggestGoals(60), type: "polimerica_estandar", method: "bolo", feeds: 6, access: "yeyunostomia" });
    expect(e.per_feed_ml).toBe(250);
    expect(e.alerts.some((a) => a.level === "danger")).toBe(true);
  });
});

describe("soporte parenteral", () => {
  it("calcula energía, GIR, osmolaridad y alerta en vía periférica", () => {
    const p = parenteral({ weightKg: 70, hours: 24, access: "periferica", dextrose: { pct: 50, ml: 500 }, aminoacids: { pct: 10, ml: 1000 }, lipids: { pct: 20, ml: 250 } });
    // 250 g dextrosa × 3.4 = 850; 100 g AA × 4 = 400; 250 mL × 2 = 500
    expect(p.kcal).toBe(1750);
    expect(p.npc_kcal).toBe(1350);
    expect(p.nitrogen_g).toBe(16);
    expect(p.gir).toBeCloseTo(2.48, 2);
    expect(p.osmolarity).toBeGreaterThan(900);
    expect(p.alerts.some((a) => a.level === "danger" && /periférica/.test(a.text))).toBe(true);
  });

  it("los volúmenes calculados desde las metas las cubren", () => {
    const g = { kcal: 2000, protein_g: 100, fluid_ml: 2100 };
    const v = parenteralFromGoals(g);
    const p = parenteral({ weightKg: 70, hours: 24, ...v });
    expect(Math.abs(p.kcal - g.kcal)).toBeLessThan(15);
    expect(p.aminoacids_g).toBe(100);
  });

  it("apego diario", () => {
    expect(dayAdherence(900, 1200)).toEqual({ pct: 75, tone: "limite" });
  });
});
