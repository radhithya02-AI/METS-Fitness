import { nutrientsForGrams, type FoodAssist, type Nutrients } from "@/domain/assist";
import type { FoodItem, MealEntry } from "@/domain/meal";
import { newId } from "@/domain/ids";
import { per100gForRef, type LineUnit, type ParsedLine, type ParsedMeal } from "@/domain/nutrition/parse";
import { macroKcalOf, num, str, timeOf, toInstant } from "../forms";

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;

export type ItemDraft = {
  name: string;
  quantity: string;
  unit: MealEntry["items"][number]["unit"];
  grams: string;
  kcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  /** Set when nutrients came from the food database, with the database's name for the food. */
  foodRefId?: string;
  matchedName?: string;
  per100g?: Nutrients;
  /** Grams in one of `unit` (a roti, a cup), so a new amount rescales the weight. */
  unitGrams?: number;
};

export type MealDraft = {
  id: string;
  localDate: string;
  time: string;
  mealType: MealEntry["mealType"];
  note: string;
  items: ItemDraft[];
  source?: MealEntry["source"];
};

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
  source: m.source,
  items: m.items.map((i) => {
    // Foods from the METS table get their per-100 g values back, so editing an amount still rescales.
    const per100g = per100gForRef(i.foodRefId);
    return per100g ? { ...itemToDraft(i, i, { matchedName: i.name, per100g }), unitGrams: i.grams / i.quantity } : itemToDraft(i, i);
  }),
});

function itemToDraft(i: Pick<FoodItem, "name" | "quantity" | "unit" | "grams" | "foodRefId">, n: Partial<Nutrients> = {}, match: Pick<ItemDraft, "matchedName" | "per100g"> = {}): ItemDraft {
  return {
    name: i.name,
    quantity: str(i.quantity),
    unit: i.unit,
    grams: str(i.grams),
    kcal: str(n.kcal),
    proteinG: str(n.proteinG),
    carbsG: str(n.carbsG),
    fatG: str(n.fatG),
    ...(i.foodRefId && { foodRefId: i.foodRefId, ...match }),
  };
}

const NUTRIENT_FIELDS = ["kcal", "proteinG", "carbsG", "fatG"] as const;

/**
 * Applies a form edit. For a food matched in the database, a new weight rescales its nutrients;
 * changing what the food is, or typing nutrients by hand, drops the database link.
 */
export function editItem(item: ItemDraft, patch: Partial<ItemDraft>): ItemDraft {
  const next = { ...item, ...patch };
  if (!item.foodRefId) return next;
  if ("name" in patch || "unit" in patch || NUTRIENT_FIELDS.some((k) => k in patch)) {
    const { foodRefId: _r, matchedName: _m, per100g: _p, unitGrams: _u, ...manual } = next;
    return manual;
  }
  // A new amount moves the weight with it ("2 rotis" → "3 rotis" is 80 g → 120 g), then the nutrients follow.
  const qty = patch.quantity === undefined ? undefined : num(patch.quantity);
  if (qty !== undefined && item.unitGrams && patch.grams === undefined) next.grams = str(Math.round(qty * item.unitGrams * 10) / 10);
  const grams = num(next.grams);
  if (grams === undefined || !item.per100g || (patch.grams === undefined && qty === undefined)) return next;
  const n = nutrientsForGrams(item.per100g, grams);
  return { ...next, kcal: str(n.kcal), proteinG: str(n.proteinG), carbsG: str(n.carbsG), fatG: str(n.fatG) };
}

const isBlank = (i: ItemDraft) => !i.name.trim() && !i.quantity && !i.grams && !i.kcal;

/**
 * Adds assistant results to the form as editable rows, replacing untouched blank rows. Nutrients are
 * left empty for foods the database didn't match, so the user fills them in rather than saving a guess.
 */
export function withAssistItems(d: MealDraft, items: FoodAssist["items"]): MealDraft {
  const added = items.map((i) => itemToDraft(i, i.nutrients ?? {}, { matchedName: i.matchedName, per100g: i.per100g }));
  // Over the item limit, the schema's message shows on save rather than items silently disappearing.
  return { ...d, source: "ai_parsed", items: [...d.items.filter((i) => !isBlank(i)), ...added] };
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
    ...(d.source && { source: d.source }),
    items: d.items.map((i) => ({
      name: i.name,
      quantity: num(i.quantity),
      unit: i.unit,
      grams: num(i.grams) ?? (i.unit === "g" || i.unit === "ml" ? num(i.quantity) : undefined),
      kcal: num(i.kcal) ?? macroKcalOf(i),
      proteinG: num(i.proteinG),
      carbsG: num(i.carbsG),
      fatG: num(i.fatG),
      ...(i.foodRefId && { foodRefId: i.foodRefId }),
    })),
  };
}

const MEAL_UNIT: Record<LineUnit, ItemDraft["unit"]> = {
  g: "g", ml: "ml", piece: "piece", slice: "slice", cup: "cup", bowl: "bowl", tbsp: "tbsp", tsp: "tsp", scoop: "scoop",
  serving: "serving", handful: "serving", clove: "piece", inch: "piece",
};

/** A line from the offline calculator as an editable form row, linked to its food so amounts rescale. */
export function lineToItem(l: ParsedLine): ItemDraft {
  return {
    name: l.name,
    quantity: str(l.quantity),
    unit: MEAL_UNIT[l.unit],
    grams: str(l.grams),
    kcal: str(l.kcal),
    proteinG: str(l.proteinG),
    carbsG: str(l.carbsG),
    fatG: str(l.fatG),
    foodRefId: l.ref,
    matchedName: l.name,
    per100g: { kcal: l.per100g.kcal, proteinG: l.per100g.proteinG, carbsG: l.per100g.carbsG, fatG: l.per100g.fatG },
    ...(l.quantity > 0 && { unitGrams: l.grams / l.quantity }),
  };
}

/**
 * Adds calculated foods to the form, replacing untouched blank rows. A recipe title ("Soya bhurji")
 * becomes the note when there isn't one. Nutrients are computed, so the meal stays a manual entry.
 */
export function withCalculatedItems(d: MealDraft, meal: ParsedMeal): MealDraft {
  return {
    ...d,
    note: d.note || meal.title || "",
    items: [...d.items.filter((i) => !isBlank(i)), ...meal.lines.map(lineToItem)],
  };
}
