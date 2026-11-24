import { describe, expect, it } from "vitest";
import { passwordSchema, passwordStrength } from "./password";

describe("contraseñas", () => {
  it("califica de débil a muy segura", () => {
    expect(passwordStrength("")).toBe(0);
    expect(passwordStrength("abcdefgh")).toBe(1); // sin número
    expect(passwordStrength("12345678")).toBe(0); // común
    expect(passwordStrength("manzana7")).toBe(2);
    expect(passwordStrength("Manzana7")).toBe(3);
    expect(passwordStrength("Manzana7!roja")).toBe(4);
  });
  it("el servidor exige 8 caracteres, letras y números", () => {
    expect(passwordSchema.safeParse("corta1").success).toBe(false);
    expect(passwordSchema.safeParse("sinnumeros").success).toBe(false);
    expect(passwordSchema.safeParse("12345678").success).toBe(false);
    expect(passwordSchema.safeParse("manzana7").success).toBe(true);
  });
});
