import { describe, expect, it } from "vitest";
import { applySportMidpoints, DEFAULT_GKG, gkgFromPct, gkgWarnings, pctFromGkg, solveGkg, type GkgState } from "./macro-gkg";

const st = (p: Partial<GkgState> = {}): GkgState => ({ ...DEFAULT_GKG, gkg: { protein: 2, carbs: 6, fat: 1 }, ...p });

describe("solveGkg", () => {
  it("con lípidos como resto completa la energía del paso 1", () => {
    const s = solveGkg(st(), 3000, 70);
    expect(s.energy).toBe(3000);
    const [p, f, c] = s.rows;
    expect(p.g).toBe(140); expect(c.g).toBe(420);
    expect(f.g).toBeCloseTo((3000 - 560 - 1680) / 9, 0);
    expect(f.isRest).toBe(true);
    expect(s.rows.reduce((a, r) => a + r.pct, 0)).toBeCloseTo(100, 0);
  });
  it("sin resto la energía es la suma de los gramos y reporta la diferencia", () => {
    const s = solveGkg(st({ rest: null }), 3000, 70);
    expect(s.energy).toBe(140 * 4 + 420 * 4 + 70 * 9);
    expect(s.diffKcal).toBe(s.energy - 3000);
  });
  it("avisa si los macros fijos superan la energía", () => {
    const s = solveGkg(st(), 2000, 70);
    expect(s.overflowKcal).toBe(240);
    expect(s.rows[1].g).toBe(0);
    expect(gkgWarnings(st(), s)[0]).toMatch(/240 kcal/);
  });
  it("si cambia el peso conserva los g/kg", () => {
    const a = solveGkg(st(), 3000, 70), b = solveGkg(st(), 3000, 80);
    expect(a.rows[0].gkg).toBe(2); expect(b.rows[0].gkg).toBe(2);
    expect(b.rows[0].g).toBe(160);
  });
  it("convierte de % a g/kg y de vuelta", () => {
    const g = gkgFromPct({ pct: { protein: 20, fat: 30, carbs: 50 }, locks: { protein: null, fat: null, carbs: null } }, 2000, 50);
    expect(g.gkg.protein).toBe(2); expect(g.gkg.carbs).toBe(5);
    const back = pctFromGkg(solveGkg({ ...g, rest: "fat" }, 2000, 50));
    expect(back.pct.protein).toBe(20);
    expect(back.pct.protein + back.pct.fat + back.pct.carbs).toBeCloseTo(100, 5);
  });
  it("aplica el punto medio del rango deportivo", () => {
    const m = applySportMidpoints(st({ load: "alto", goal: "hipertrofia" }));
    expect(m.gkg).toEqual({ protein: 1.9, carbs: 8, fat: 1.15 });
  });
});
