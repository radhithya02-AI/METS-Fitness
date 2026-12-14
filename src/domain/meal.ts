import { z } from "zod";
import { fixed, logFields, round, text } from "./base";
import { macroKcal } from "./profile";
import type { Warning } from "./result";

const macro = fixed(0, 1000, 1);

export const FOOD_UNITS = ["g", "ml", "serving", "piece", "cup", "bowl", "tbsp", "tsp", "slice", "scoop"] as const;

const foodItem = z.object({
  name: text(1, 120),
  quantity: z.number().positive().max(10_000),
  unit: z.enum(FOOD_UNITS),
  /** Resolved weight in grams. */
  grams: fixed(0, 5000, 1),
  kcal: z.number().int().min(0).max(5000),
  proteinG: macro,
  carbsG: macro,
  fatG: macro,
  fiberG: macro.optional(),
  /** Link to a food database entry (e.g. USDA FoodData Central), when nutrients came from one. */
  foodRefId: text(1, 64).optional(),
  confidence: z.number().min(0).max(1).optional(),
});
export type FoodItem = z.output<typeof foodItem>;

export const mealEntryInput = z.object({
  ...logFields,
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  note: z.string().max(500).optional(),
  items: z.array(foodItem).min(1).max(50),
});
export type MealEntry = z.output<typeof mealEntryInput>;

export type MacroTotals = { kcal: number; proteinG: number; carbsG: number; fatG: number };

const ITEM_MACRO_TOLERANCE = 0.15;
const MIN_KCAL_TO_CHECK = 50;

export function sumMacros(items: readonly Pick<FoodItem, keyof MacroTotals>[]): MacroTotals {
  const t = items.reduce(
    (a, i) => ({ kcal: a.kcal + i.kcal, proteinG: a.proteinG + i.proteinG, carbsG: a.carbsG + i.carbsG, fatG: a.fatG + i.fatG }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );
  return { kcal: t.kcal, proteinG: round(t.proteinG, 1), carbsG: round(t.carbsG, 1), fatG: round(t.fatG, 1) };
}

/** Flags items whose macros don't add up to their calories, instead of rejecting them. */
export function mealWarnings(meal: MealEntry): Warning[] {
  const warnings: Warning[] = [];
  meal.items.forEach((item, i) => {
    if (item.kcal < MIN_KCAL_TO_CHECK) return;
    const fromMacros = macroKcal(item.proteinG, item.carbsG, item.fatG);
    if (Math.abs(fromMacros - item.kcal) > item.kcal * ITEM_MACRO_TOLERANCE) {
      warnings.push({ code: "macro_mismatch", path: `items.${i}`, message: `${item.name}: macros add up to ${Math.round(fromMacros)} kcal, not ${item.kcal}.` });
    }
  });
  return warnings;
}
