import { describe, expect, it } from "vitest";
import { habitStatus, mondayOf } from "./habits";

describe("hábitos", () => {
  it("diario: marca hoy y cuenta los últimos 7 días", () => {
    const s = habitStatus("diaria", ["2026-11-28", "2026-11-26", "2026-11-10"], "2026-11-28");
    expect(s.doneNow).toBe(true);
    expect(s.periods.map((p) => p.day)).toEqual(["2026-11-22", "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"]);
    expect(s.count).toBe(2);
  });
  it("semanal: cualquier día de la semana cuenta", () => {
    expect(mondayOf("2026-11-28")).toBe("2026-11-23");
    const s = habitStatus("semanal", ["2026-11-24", "2026-11-12"], "2026-11-28", 4);
    expect(s.doneNow).toBe(true);
    expect(s.periods.map((p) => p.done)).toEqual([false, true, false, true]);
  });
  it("sin marcas: nada hecho", () => {
    expect(habitStatus("diaria", [], "2026-11-28").count).toBe(0);
  });
});
