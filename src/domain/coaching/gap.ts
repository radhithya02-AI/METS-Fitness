import { FOODS } from "../nutrition/foods";
import { nutritionFor, sumNutrition, type Nutrition } from "../nutrition/parse";

type Remaining = { kcal: number; proteinG: number; carbsG: number; fatG: number };

/** Everyday portions the suggestions are built from, with the text the meal calculator reads back. */
const PORTIONS: readonly { foodId: string; grams: number; text: string; veg: boolean; eggs?: boolean }[] = [
  { foodId: "paneer", grams: 100, text: "100 g paneer", veg: true },
  { foodId: "soya-chunks", grams: 50, text: "50 g soya chunks", veg: true },
  { foodId: "tofu", grams: 150, text: "150 g tofu", veg: true },
  { foodId: "greek-yogurt", grams: 200, text: "200 g greek yogurt", veg: true },
  { foodId: "curd", grams: 200, text: "200 g curd", veg: true },
  { foodId: "whey", grams: 30, text: "1 scoop whey", veg: true },
  { foodId: "milk-toned", grams: 258, text: "250 ml milk", veg: true },
  { foodId: "dal-cooked", grams: 150, text: "1 bowl dal", veg: true },
  { foodId: "chickpeas", grams: 150, text: "1 bowl chole", veg: true },
  { foodId: "moong-sprouts", grams: 100, text: "100 g sprouts", veg: true },
  { foodId: "roasted-chana", grams: 30, text: "30 g roasted chana", veg: true },
  { foodId: "peanuts", grams: 30, text: "30 g peanuts", veg: true },
  { foodId: "almonds", grams: 20, text: "20 g almonds", veg: true },
  { foodId: "roti", grams: 80, text: "2 rotis", veg: true },
  { foodId: "rice-cooked", grams: 150, text: "1 bowl rice", veg: true },
  { foodId: "oats", grams: 40, text: "40 g oats", veg: true },
  { foodId: "banana", grams: 118, text: "1 banana", veg: true },
  { foodId: "egg", grams: 100, text: "2 eggs", veg: false, eggs: true },
  { foodId: "egg-white", grams: 132, text: "4 egg whites", veg: false, eggs: true },
  { foodId: "chicken-breast-cooked", grams: 150, text: "150 g grilled chicken", veg: false },
  { foodId: "tuna", grams: 100, text: "100 g tuna", veg: false },
  { foodId: "fish", grams: 150, text: "150 g fish", veg: false },
];

export type Diet = "veg" | "eggetarian" | "any";

/**
 * The part of what's left that the next meal should cover: a third before 11 am, half before 4 pm,
 * then all of it, so suggestions are a realistic meal rather than the whole day's remainder at once.
 */
export function nextMealGap(gap: Remaining, hour: number): Remaining {
  const meals = hour < 11 ? 3 : hour < 16 ? 2 : 1;
  return { kcal: gap.kcal / meals, proteinG: gap.proteinG / meals, carbsG: gap.carbsG / meals, fatG: gap.fatG / meals };
}
export type GapIdea = { text: string; nutrition: Nutrition; /** 0-100, how closely it fills the gap. */ fit: number };

const FOOD = new Map(FOODS.map((f) => [f.id, f]));

/**
 * How badly a choice fills the gap: protein shortfall costs most (it's the hardest target to hit late
 * in the day), going over calories next, then carbs and fat. Leaving some calories unused is cheap.
 */
function cost(n: Nutrition, gap: Remaining): number {
  const proteinShort = Math.max(0, gap.proteinG - n.proteinG);
  const proteinOver = Math.max(0, n.proteinG - gap.proteinG - 10);
  const kcalOver = Math.max(0, n.kcal - gap.kcal);
  const kcalUnder = Math.max(0, gap.kcal - n.kcal);
  return 4 * proteinShort + proteinOver + 0.6 * kcalOver + 0.08 * kcalUnder + 0.3 * Math.max(0, n.carbsG - Math.max(0, gap.carbsG)) + 0.6 * Math.max(0, n.fatG - Math.max(0, gap.fatG));
}

/**
 * Up to three food combinations (one or two everyday portions) that best fill what's left of today's
 * targets, from the offline food table. Nothing is suggested once under 120 kcal or 10 g protein remain.
 */
export function closeTheGap(gap: Remaining, diet: Diet = "any", limit = 3): GapIdea[] {
  if (gap.kcal < 120 && gap.proteinG < 10) return [];
  const allowed = PORTIONS.filter((p) => diet === "any" || p.veg || (diet === "eggetarian" && p.eggs));
  const single = allowed.map((p) => ({ texts: [p.text], n: nutritionFor(FOOD.get(p.foodId)!.per100g, p.grams) }));
  const pairs = single.flatMap((a, i) => single.slice(i + 1).map((b) => ({ texts: [...a.texts, ...b.texts], n: sumNutrition([a.n, b.n]) })));
  const worst = cost({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }, gap) || 1;
  return [...single, ...pairs]
    .map((c) => ({ text: c.texts.join(", "), nutrition: c.n, c: cost(c.n, gap) }))
    .sort((a, b) => a.c - b.c || a.text.localeCompare(b.text))
    .slice(0, limit)
    .map(({ text, nutrition, c }) => ({ text, nutrition, fit: Math.max(0, Math.round(100 * (1 - c / worst))) }));
}
