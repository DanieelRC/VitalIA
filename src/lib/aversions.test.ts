import { describe, expect, it } from "vitest";
import { aversionHits, checkMenu, mentions, parseAversions, type Aversion } from "./aversions";

const A: Aversion[] = [
  { food: "cebolla", mode: "evitar", max_week: 0 },
  { food: "sardina", mode: "evitar", max_week: 0 },
  { food: "jitomate", mode: "evitar", max_week: 0 },
  { food: "papaya", mode: "reducir", max_week: 1 },
];

describe("alimentos rechazados", () => {
  it("encuentra palabras sin acentos, en plural y dentro de frases", () => {
    expect(mentions("Sardinas en salsa", "sardina")).toBe(true);
    expect(mentions("Jitomate saladet", "jitomate")).toBe(true);
    expect(mentions("Salmón a la plancha", "salmon")).toBe(true);
    expect(mentions("Nueces picadas", "nuez")).toBe(true);
    expect(mentions("Colación de media tarde", "col")).toBe(false);
    expect(mentions("Cebollín", "cebolla")).toBe(false);
  });

  it("revisa nombre e ingredientes de la receta", () => {
    const r = { name: "Tacos de pollo", ingredients: [{ name: "Tortilla de maíz" }, { name: "Cebolla blanca" }] };
    expect(aversionHits(r, A).map((a) => a.food)).toEqual(["cebolla"]);
  });

  it("marca las comidas a evitar y cuenta las de reducir por semana", () => {
    const recipes = new Map([["r1", { name: "Coctel de papaya" }], ["r2", { name: "Ensalada", ingredients: [{ name: "jitomate" }] }]]);
    const menu = [
      { day: 1, meal: 0, recipe_id: "r1" }, { day: 3, meal: 0, recipe_id: "r1" },
      { day: 2, meal: 2, recipe_id: "r2" }, { day: 4, meal: 2, text: "Pescado con cebolla" },
    ];
    const r = checkMenu(menu, recipes, A);
    expect(r.avoided).toEqual([{ day: 2, meal: 2, foods: ["jitomate"] }, { day: 4, meal: 2, foods: ["cebolla"] }]);
    expect(r.exceeded).toEqual([{ food: "papaya", count: 2, max: 1 }]);
  });

  it("ignora valores guardados malformados", () => {
    expect(parseAversions(null)).toEqual([]);
    expect(parseAversions([{ food: "papaya", mode: "reducir" }])).toEqual([{ food: "papaya", mode: "reducir", max_week: 1 }]);
  });
});
