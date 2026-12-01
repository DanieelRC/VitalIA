import { describe, expect, it } from "vitest";
import { parseNum } from "./num";

describe("parseNum", () => {
  it("lo incompleto vale 0", () => {
    for (const v of ["", " ", "-", "−", "-.", ".", "abc", null, undefined]) expect(parseNum(v)).toBe(0);
  });
  it("acepta signo, coma decimal y menos tipográfico", () => {
    expect(parseNum("-500")).toBe(-500);
    expect(parseNum("−300")).toBe(-300);
    expect(parseNum("72,5")).toBe(72.5);
    expect(parseNum(" 300 ")).toBe(300);
  });
});
