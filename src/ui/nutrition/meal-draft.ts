import { macroKcal } from "@/domain/profile";
import type { MealEntry } from "@/domain/meal";
import { newId } from "@/domain/ids";
import { num, str, timeOf, toInstant } from "../forms";

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
export const FOOD_UNITS = ["g", "ml", "serving", "piece"] as const;

export type ItemDraft = {
  name: string;
  quantity: string;
  unit: (typeof FOOD_UNITS)[number];
  grams: string;
  kcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
};

export type MealDraft = { id: string; localDate: string; time: string; mealType: MealEntry["mealType"]; note: string; items: ItemDraft[] };

export const emptyItem = (): ItemDraft => ({ name: "", quantity: "", unit: "g", grams: "", kcal: "", proteinG: "", carbsG: "", fatG: "" });

/** Suggests the meal from the time of day, so the common case needs no tap. */
export function mealTypeAt(time: string): MealEntry["mealType"] {
  const hour = Number(time.slice(0, 2));
  if (hour >= 4 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 17 && hour < 22) return "dinner";
  return "snack";
}

export const newMealDraft = (localDate: string, time: string): MealDraft => ({
  id: newId(),
  localDate,
  time,
  mealType: mealTypeAt(time),
  note: "",
  items: [emptyItem()],
});

export const mealToDraft = (m: MealEntry): MealDraft => ({
  id: m.id,
  localDate: m.localDate,
  time: timeOf(m.occurredAt),
  mealType: m.mealType,
  note: m.note ?? "",
  items: m.items.map((i) => ({
    name: i.name,
    quantity: str(i.quantity),
    unit: i.unit,
    grams: str(i.grams),
    kcal: str(i.kcal),
    proteinG: str(i.proteinG),
    carbsG: str(i.carbsG),
    fatG: str(i.fatG),
  })),
});

/** Calories implied by an item's macros (4/4/9), when all three are filled in. */
export function kcalFromMacros(item: ItemDraft): number | undefined {
  const [p, c, f] = [num(item.proteinG), num(item.carbsG), num(item.fatG)];
  return p === undefined || c === undefined || f === undefined ? undefined : Math.round(macroKcal(p, c, f));
}

/**
 * Builds the value to validate. Grams default to the quantity for g and ml; calories default to the
 * macros' total. Everything else is left for the shared schema to check.
 */
export function draftToMeal(d: MealDraft): unknown {
  return {
    id: d.id,
    localDate: d.localDate,
    occurredAt: toInstant(d.localDate, d.time),
    mealType: d.mealType,
    ...(d.note.trim() && { note: d.note.trim() }),
    items: d.items.map((i) => ({
      name: i.name,
      quantity: num(i.quantity),
      unit: i.unit,
      grams: num(i.grams) ?? (i.unit === "g" || i.unit === "ml" ? num(i.quantity) : undefined),
      kcal: num(i.kcal) ?? kcalFromMacros(i),
      proteinG: num(i.proteinG),
      carbsG: num(i.carbsG),
      fatG: num(i.fatG),
    })),
  };
}
