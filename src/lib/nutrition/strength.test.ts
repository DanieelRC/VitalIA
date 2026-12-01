import { describe, expect, it } from "vitest";
import { compareWeeks, guessGroup, itemOneRm, loadsFor, oneRmHistory, parseWeek, weekSummary, type StrengthItem } from "./strength";

const it_ = (p: Partial<StrengthItem>): StrengthItem => ({ id: Math.random().toString(), day: 0, name: "Sentadilla", group: "pierna", sets: 4, reps: 8, load: 60, ...p });

describe("fuerza semanal", () => {
  it("1RM por Epley y Brzycki con % de intensidad", () => {
    const r = itemOneRm({ load: 100, reps: 10 })!;
    expect(r.epley).toBe(133.3);
    expect(r.brzycki).toBe(133.3);
    expect(r.pct).toBe(75);
    expect(itemOneRm({ load: 100, reps: 1 })!.epley).toBe(100);
    expect(itemOneRm({ load: 0, reps: 8 })).toBeNull();
    expect(itemOneRm({ load: 40, reps: 20 })!.reliable).toBe(false);
  });

  it("cargas sugeridas redondeadas a 0.5 kg", () => {
    expect(loadsFor(133.3)).toEqual([{ pct: 60, kg: 80 }, { pct: 70, kg: 93.5 }, { pct: 80, kg: 106.5 }, { pct: 90, kg: 120 }]);
  });

  it("volumen y series por grupo y por día; mejor 1RM por ejercicio", () => {
    const s = weekSummary({ items: [
      it_({ day: 0 }), it_({ day: 3, load: 70, reps: 6 }), it_({ day: 1, name: "Press de banca", group: "pecho", sets: 3, reps: 10, load: 40 }), it_({ day: 1, name: "  ", load: 999 }),
    ] });
    expect(s.trainingDays).toBe(3);
    expect(s.groups.find((g) => g.key === "pierna")).toMatchObject({ sets: 8, volume: 4 * 8 * 60 + 4 * 6 * 70 });
    expect(s.groups.find((g) => g.key === "pecho")).toMatchObject({ sets: 3, volume: 1200 });
    expect(s.totalVolume).toBe(1920 + 1680 + 1200);
    expect(s.best.find((b) => b.name === "Sentadilla")!.oneRm).toBe(84); // 70 × (1 + 6/30)
  });

  it("compara con el registro anterior ignorando acentos y mayúsculas", () => {
    const prev = { items: [it_({ name: "Jalón al pecho", group: "espalda", load: 40, reps: 10 })] };
    const now = { items: [it_({ name: "jalon al pecho", group: "espalda", load: 45, reps: 10 }), it_({ name: "Remo", group: "espalda" })] };
    const c = compareWeeks(now, prev);
    expect(c[0]).toMatchObject({ prev: 53.3, oneRm: 60, diffKg: 6.7, diffPct: 12.6 });
    expect(c[1].prev).toBeNull();
  });

  it("historial ordenado por fecha y datos guardados saneados", () => {
    const h = oneRmHistory([{ date: "2026-12-08", week: { items: [it_({ load: 70 })] } }, { date: "2026-12-01", week: { items: [it_({})] } }]);
    expect(h.points.map((p) => p.date)).toEqual(["2026-12-01", "2026-12-08"]);
    expect(h.points[1].sentadilla).toBe(88.7);
    expect(parseWeek({ items: [{ day: 9, name: "X", group: "nada", sets: "3", reps: null, load: "x" }] }).items[0]).toMatchObject({ day: 6, group: "otro", sets: 3, reps: 0, load: 0 });
    expect(parseWeek(null).items).toEqual([]);
  });

  it("adivina el grupo muscular", () => {
    expect(guessGroup("Cuádriceps")).toBe("pierna");
    expect(guessGroup("Glúteo")).toBe("gluteo");
    expect(guessGroup("Dorsales")).toBe("espalda");
    expect(guessGroup(null)).toBe("otro");
  });
});
