import { describe, expect, it } from "vitest";
import { macroKcal } from "../profile";
import { DISHES, FOODS } from "./foods";
import { customFood, nutritionFor, parseMeal, singular, sumNutrition } from "./parse";

const line = (text: string) => {
  const m = parseMeal(text);
  expect(m.unmatched).toEqual([]);
  expect(m.lines).toHaveLength(1);
  return m.lines[0]!;
};

describe("food table", () => {
  it("has unique ids and every dish ingredient exists", () => {
    const ids = new Set(FOODS.map((f) => f.id));
    expect(ids.size).toBe(FOODS.length);
    for (const d of DISHES) for (const [id] of d.ingredients) expect(ids, `${d.id} → ${id}`).toContain(id);
    expect(new Set(DISHES.map((d) => d.id)).size).toBe(DISHES.length);
  });

  it("has per-100 g values whose macros explain the calories (Atwater, fiber at 2 kcal/g, within 15% or 10 kcal)", () => {
    for (const f of FOODS) {
      const { kcal, proteinG, carbsG, fatG } = f.per100g;
      expect(proteinG + carbsG + fatG, f.id).toBeLessThanOrEqual(100.5);
      // Carbs here include fiber, which yields ~2 kcal/g rather than 4.
      const fromMacros = macroKcal(proteinG, carbsG, fatG) - 2 * f.per100g.fiberG;
      expect(Math.abs(fromMacros - kcal), `${f.id}: ${fromMacros} vs ${kcal}`).toBeLessThanOrEqual(Math.max(10, kcal * 0.15));
    }
  });

  it("covers the Indian and global staples", () => {
    for (const q of ["soya chunks", "paneer", "egg", "chicken breast", "rice", "roti", "chapati", "dal", "moong dal", "rajma", "oats", "milk", "curd", "banana", "apple", "onion", "tomato", "spinach", "ghee", "oil", "peanut butter", "whey", "tofu", "salmon", "poha", "idli"]) {
      expect(parseMeal(`100 g ${q}`).lines, q).toHaveLength(1);
    }
  });
});

describe("parseMeal: amounts and units", () => {
  it("reads grams written together or apart, before or after the food", () => {
    expect(line("80g soya chunks").grams).toBe(80);
    expect(line("soya chunks 80 g").grams).toBe(80);
    expect(line("chicken breast 0.2kg").grams).toBe(200);
  });

  it("matches soya chunks to the label values (52 g protein per 100 g)", () => {
    const l = line("100g soya chunks");
    expect(l).toMatchObject({ kcal: 345, proteinG: 52, carbsG: 33, fatG: 0.5, ref: "food:soya-chunks" });
  });

  it("counts pieces, with sizes", () => {
    expect(line("3 eggs")).toMatchObject({ unit: "piece", quantity: 3, grams: 150, kcal: 215 });
    expect(line("2 rotis")).toMatchObject({ grams: 80, unit: "piece" });
    expect(line("1 large banana").grams).toBeCloseTo(153.4);
    expect(line("1 small onion").grams).toBeCloseTo(77);
  });

  it("uses household measures and density", () => {
    expect(line("1 tsp oil")).toMatchObject({ grams: 4.5, kcal: 40, fatG: 4.5 });
    expect(line("1 tbsp ghee").grams).toBe(14);
    expect(line("200 ml milk")).toMatchObject({ unit: "ml", quantity: 200, grams: 206 });
    expect(line("1 glass milk").assumption).toMatch(/250 ml/);
    expect(line("1 scoop whey").proteinG).toBe(23.4);
    expect(line("1 katori dal").grams).toBe(150);
    expect(line("2 slices brown bread").grams).toBe(56);
  });

  it("reads fractions and number words", () => {
    expect(line("1/2 cup oats").grams).toBe(40.5);
    expect(line("½ cup oats").grams).toBe(40.5);
    expect(line("half cup oats").grams).toBe(40.5);
    expect(line("1 1/2 cups rice").grams).toBe(237);
    expect(line("a cup of milk").grams).toBe(244);
    expect(line("two eggs").grams).toBe(100);
  });

  it("guesses sensibly when the amount is missing, and says so", () => {
    const rice = line("rice");
    expect(rice).toMatchObject({ unit: "bowl", grams: 150 });
    expect(rice.assumption).toMatch(/No amount given/);
    expect(line("oil").unit).toBe("tsp");
    expect(line("200 rice")).toMatchObject({ grams: 200, unit: "g" });
    expect(line("2 dal").grams).toBe(300);
    expect(line("1 cup spinach").assumption).toBeUndefined();
    expect(line("1 cup paneer").grams).toBe(130);
    expect(line("1 tbsp tomato").assumption).toMatch(/taken as 15 g/);
    expect(line("1 handful mixed veg").assumption).toMatch(/taken as 30 g/);
  });

  it("picks cooked or raw from the words", () => {
    expect(line("100g rice").ref).toBe("food:rice-cooked");
    expect(line("100g raw rice").ref).toBe("food:rice-raw");
    expect(line("150g grilled chicken").ref).toBe("food:chicken-breast-cooked");
    expect(line("150g chicken breast").ref).toBe("food:chicken-breast");
  });
});

describe("parseMeal: recipes and dishes", () => {
  it("reads a titled ingredient list and totals it", () => {
    const m = parseMeal("Soya bhurji: 80g soya chunks, 1 onion, 1 tomato, 1 tsp oil");
    expect(m.title).toBe("Soya bhurji");
    expect(m.unmatched).toEqual([]);
    expect(m.lines.map((l) => l.ref)).toEqual(["food:soya-chunks", "food:onion", "food:tomato", "food:oil"]);
    // 276 + 44 + 22 + 40 kcal; protein 41.6 + 1.2 + 1.1.
    expect(m.totals.kcal).toBe(382);
    expect(m.totals.proteinG).toBeCloseTo(43.9, 1);
    expect(m.totals).toEqual(sumNutrition(m.lines));
  });

  it("expands a dish name to its standard recipe, per ingredient", () => {
    const d = line("1 plate chicken biryani");
    expect(d.ref).toBe("dish:chicken-biryani");
    expect(d.parts?.length).toBeGreaterThan(3);
    expect(d.kcal).toBe(sumNutrition(d.parts!).kcal);
    expect(d.kcal).toBeGreaterThan(500);
    const two = line("2 bowls dal tadka");
    expect(two.kcal).toBeCloseTo(2 * line("dal tadka").kcal, -1);
    expect(line("dal tadka").assumption).toMatch(/1 bowl/);
  });

  it("weighs a dish by grams too, keeping its per-100 g values", () => {
    const d = line("300 g rajma chawal");
    expect(d).toMatchObject({ unit: "g", grams: 300 });
    expect(nutritionFor(d.per100g, 300).kcal).toBeCloseTo(d.kcal, -1);
  });

  it("prefers the dish at top level and the food inside a recipe", () => {
    expect(line("poha").ref).toBe("dish:poha-dish");
    expect(parseMeal("Breakfast: 60g poha, 1 tsp oil").lines[0]!.ref).toBe("food:poha");
  });

  it("splits on commas, and, plus, new lines and 'with'", () => {
    const m = parseMeal("2 rotis and 1 bowl dal + 1 tsp ghee\n100g curd; oats with banana");
    expect(m.lines.map((l) => l.ref)).toEqual(["food:roti", "food:dal-cooked", "food:ghee", "food:curd", "food:oats", "food:banana"]);
    expect(parseMeal("oats with milk").lines[0]!.ref).toBe("dish:oats-porridge");
  });

  it("returns what it can't read instead of guessing", () => {
    const m = parseMeal("2 eggs, 1 zorblax bar, ");
    expect(m.lines).toHaveLength(1);
    expect(m.unmatched).toEqual(["1 zorblax bar"]);
    expect(parseMeal("").lines).toEqual([]);
    expect(parseMeal("2 cups").unmatched).toEqual(["2 cups"]);
  });

  it("uses the user's own foods first", () => {
    const bar = customFood({ id: "bar1", name: "Zorblax bar", aliases: ["Zorblax"], per100g: { kcal: 400, proteinG: 33, carbsG: 40, fatG: 12 }, pieceGrams: 60 });
    const m = parseMeal("1 zorblax", [bar]);
    expect(m.lines[0]).toMatchObject({ ref: "custom:bar1", grams: 60, kcal: 240, proteinG: 19.8 });
    expect(customFood({ id: "x", name: "X", per100g: { kcal: 1, proteinG: 0, carbsG: 0, fatG: 0 }, servingGrams: 50 }).portions).toEqual({ serving: 50 });
  });
});

describe("singular", () => {
  it("handles common plural forms", () => {
    expect(["tomatoes", "rotis", "strawberries", "eggs", "dishes", "glass", "hummus", "dal"].map(singular)).toEqual(["tomato", "roti", "strawberry", "egg", "dish", "glass", "hummus", "dal"]);
  });
});
