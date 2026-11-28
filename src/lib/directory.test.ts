import { describe, expect, it } from "vitest";
import { bayesScore, buildQuote, effectivePrice, haversineKm, matchArea, slugify, type Area, type Service } from "./directory";

const area = (a: Partial<Area>): Area => ({ id: "x", kind: "zona", name: null, include: true, lat: null, lng: null, radius_km: null, extra_fee: 0, days: null, min_notice_hours: 24, notes: null, ...a });
const svc = (s: Partial<Service>): Service => ({ id: "s", name: "Consulta", description: null, modality: "consultorio", duration_min: 60, price: 500, price_from: false, is_first: false, sessions: 1, promo_price: null, promo_until: null, ...s });

describe("directorio", () => {
  it("distancia entre el Zócalo y el Ángel (~3.4 km)", () => {
    expect(haversineKm(19.4326, -99.1332, 19.4270, -99.1677)).toBeCloseTo(3.66, 1);
  });

  it("zonas: la exclusión gana, luego nombre, luego radio", () => {
    const areas = [
      area({ id: "r", kind: "radio", lat: 19.4326, lng: -99.1332, radius_km: 5, extra_fee: 100 }),
      area({ id: "z", name: "Coyoacán", extra_fee: 150 }),
      area({ id: "e", name: "Tepito", include: false }),
    ];
    expect(matchArea(areas, { lat: 19.4326, lng: -99.1332, area: "Tepito, Cuauhtémoc" }).ok).toBe(false);
    const byName = matchArea(areas, { area: "Del Carmen, Coyoacán" });
    expect(byName.ok && byName.area.id).toBe("z");
    const byRadius = matchArea(areas, { lat: 19.44, lng: -99.14, area: "Centro" });
    expect(byRadius.ok && byRadius.area.id).toBe("r");
    expect(matchArea(areas, { lat: 20.6, lng: -103.3, area: "Guadalajara" }).ok).toBe(false);
  });

  it("cotización con promoción vigente y costo de zona", () => {
    const services = [svc({ id: "a", price: 800, promo_price: 600, promo_until: "2999-01-01", is_first: true }), svc({ id: "b", name: "Paquete", price: 2000, sessions: 4 })];
    const q = buildQuote(services, ["a", "b"], { label: "Domicilio", amount: 150 });
    expect(q.total).toBe(2750);
    expect(q.lines[1].label).toMatch(/4 sesiones/);
    expect(effectivePrice(svc({ price: 800, promo_price: 600, promo_until: "2000-01-01" }))).toBe(800);
  });

  it("promedio bayesiano y slug", () => {
    expect(bayesScore(5, 1)).toBeLessThan(bayesScore(4.8, 80));
    expect(slugify("Dra. Ana López Ñúñez")).toBe("dra-ana-lopez-nunez");
  });
});
