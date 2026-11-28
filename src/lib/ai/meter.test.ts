import { describe, expect, it } from "vitest";
import { budgetForQueries, friendly, nearestLength, patientMeter, proMeter, queriesFor } from "./meter";

describe("medidor de IA", () => {
  it("consultas por plan con el promedio de producción", () => {
    expect(queriesFor(3)).toBe(85);
    expect(queriesFor(10)).toBe(280);
    expect(queriesFor(20)).toBe(570);
    expect(friendly(7.9)).toBe(7);
    expect(budgetForQueries(100)).toBe(3.5);
  });

  it("nutriólogo: usa el promedio real si existe", () => {
    const m = proMeter({ enabled: true, budget: 10, spent: 8.5, calls: 200, avg_pro: 0.05, avg_patient: null, pro_reserve_pct: 20 });
    expect(m.pct).toBe(85);
    expect(m.remaining).toBe(30);
    expect(m.tone).toBe("warn");
  });

  it("paciente: mensajes de hoy y del mes", () => {
    const m = patientMeter({ enabled: true, today: 3, daily_limit: 20, month_tokens: 11000, month_tokens_limit: 55000, month_msgs: 10, clinic_available: true });
    expect(m.leftToday).toBe(17);
    expect(m.monthLeft).toBe(40);
    expect(m.blocked).toBeNull();
    expect(patientMeter({ enabled: true, today: 20, daily_limit: 20, month_tokens: 0, month_tokens_limit: 1, month_msgs: 0, clinic_available: true }).blocked).toMatch(/hoy/);
  });

  it("largo de respuesta más cercano", () => {
    expect(nearestLength("paciente", 700)).toBe(800);
    expect(nearestLength("nutriologo", 3500)).toBe(4000);
  });
});
