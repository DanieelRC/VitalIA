import { describe, expect, it } from "vitest";
import { dayLabel, safeUrl } from "./notifications";

describe("notificaciones", () => {
  it("solo redirige a rutas del consultorio", () => {
    expect(safeUrl("/consultorio/agenda")).toBe("/consultorio/agenda");
    expect(safeUrl("/consultorio")).toBe("/consultorio");
    expect(safeUrl("https://otro.sitio/consultorio")).toBe("/consultorio/notificaciones");
    expect(safeUrl("//otro.sitio")).toBe("/consultorio/notificaciones");
    expect(safeUrl("/consultoriox")).toBe("/consultorio/notificaciones");
    expect(safeUrl(null)).toBe("/consultorio/notificaciones");
  });
  it("agrupa por día en la zona del consultorio", () => {
    const now = new Date("2026-11-24T18:00:00Z"); // 12:00 en CDMX
    expect(dayLabel("2026-11-24T15:00:00Z", now)).toBe("Hoy");
    expect(dayLabel("2026-11-24T03:00:00Z", now)).toBe("Ayer"); // 21:00 del 23 en CDMX
    expect(dayLabel("2026-11-20T18:00:00Z", now)).toMatch(/20 de noviembre/);
  });
});
