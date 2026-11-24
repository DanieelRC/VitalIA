import { describe, expect, it } from "vitest";
import { diametersCm } from "./fields";

describe("diámetros óseos", () => {
  it("convierte a cm los valores anotados en mm", () => {
    expect(diametersCm({ humero: 64, codo: 74, muneca: 5.6, femur: 95.5 })).toEqual({ humero: 6.4, codo: 7.4, muneca: 5.6, femur: 9.55 });
  });
});
