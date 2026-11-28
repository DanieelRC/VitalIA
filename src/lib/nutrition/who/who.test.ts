import { describe, expect, it } from "vitest";
import { interpret, lms, percentile, valueAt, zscore } from ".";

// Valores de referencia publicados por la OMS (tablas de puntajes Z)
describe("curvas OMS", () => {
  it("medianas al nacer", () => {
    expect(lms("peso_edad", "M", 0)?.M).toBeCloseTo(3.3464, 4);
    expect(lms("talla_edad", "F", 0)?.M).toBeCloseTo(49.1477, 3);
  });

  it("peso para la edad: niño de 12 meses", () => {
    // OMS: mediana 9.6 kg, −2 DE 7.7 kg, +2 DE 12.0 kg
    const p = lms("peso_edad", "M", 12)!;
    expect(valueAt(p, 0)).toBeCloseTo(9.6, 1);
    expect(valueAt(p, -2)).toBeCloseTo(7.7, 1);
    expect(valueAt(p, 2)).toBeCloseTo(12.0, 1);
    expect(zscore("peso_edad", "M", 12, 9.6)).toBeCloseTo(0, 1);
  });

  it("IMC para la edad a los 10 años (referencia 2007)", () => {
    // OMS 2007, niña de 120 meses: mediana 16.6, +1 DE 19.0, +2 DE 22.6
    const p = lms("imc_edad", "F", 120)!;
    expect(valueAt(p, 0)).toBeCloseTo(16.6, 1);
    expect(valueAt(p, 2)).toBeCloseTo(22.6, 1);
    const z = zscore("imc_edad", "F", 120, 22.4)!;
    expect(interpret("imc_edad", z, 120).label).toBe("Sobrepeso");
  });

  it("corrección más allá de +3 DE y percentiles", () => {
    const p = lms("peso_edad", "M", 24)!;
    const z = zscore("peso_edad", "M", 24, valueAt(p, 3) + (valueAt(p, 3) - valueAt(p, 2)))!;
    expect(z).toBeCloseTo(4, 1);
    expect(percentile(0)).toBe(50);
    expect(percentile(-2)).toBeCloseTo(2.3, 1);
  });

  it("fuera de rango no calcula", () => {
    expect(zscore("peso_edad", "M", 130, 30)).toBeNull();
    expect(zscore("pc_edad", "F", 61, 50)).toBeNull();
  });
});
