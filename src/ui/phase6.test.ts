import { describe, expect, it } from "vitest";
import { mealEntryInput } from "@/domain/meal";
import { parseMeal, per100gForRef } from "@/domain/nutrition/parse";
import { draftToMeal, editItem, lineToItem, mealToDraft, newMealDraft, withCalculatedItems } from "./nutrition/meal-draft";

describe("calculator rows in the meal form", () => {
  it("adds parsed foods as linked rows, replacing a blank row and keeping the title as the note", () => {
    const parsed = parseMeal("Soya bhurji: 80g soya chunks, 1 onion, 1 tsp oil");
    const d = withCalculatedItems(newMealDraft("2026-12-14", "08:00"), parsed);
    expect(d.note).toBe("Soya bhurji");
    expect(d.items.map((i) => [i.name, i.unit, i.grams])).toEqual([["Soya chunks (dry)", "g", "80"], ["Onion", "piece", "110"], ["Cooking oil", "tsp", "4.5"]]);
    const saved = mealEntryInput.safeParse(draftToMeal(d));
    expect(saved.success).toBe(true);
    expect(saved.data?.items[0]).toMatchObject({ kcal: 276, proteinG: 41.6, foodRefId: "food:soya-chunks" });
    expect(withCalculatedItems({ ...d, note: "mine" }, parsed).note).toBe("mine");
  });

  it("rescales grams and nutrients when the amount changes", () => {
    const roti = lineToItem(parseMeal("2 rotis").lines[0]!);
    const three = editItem(roti, { quantity: "3" });
    expect(three).toMatchObject({ grams: "120", kcal: "317", unitGrams: 40 });
    const typed = editItem(roti, { grams: "50" });
    expect(typed.kcal).toBe("132");
    expect(editItem(roti, { proteinG: "9" }).foodRefId).toBeUndefined();
    expect(editItem(roti, { quantity: "x" }).grams).toBe("80");
  });

  it("keeps rescaling after a saved meal is reopened", () => {
    const d = withCalculatedItems(newMealDraft("2026-12-14", "08:00"), parseMeal("2 eggs, 1 plate chicken biryani"));
    const saved = mealEntryInput.parse(draftToMeal(d));
    const back = mealToDraft(saved);
    expect(back.items[0]!.per100g?.kcal).toBe(143);
    expect(editItem(back.items[0]!, { quantity: "3" }).kcal).toBe("215");
    expect(back.items[1]!.per100g).toEqual(per100gForRef("dish:chicken-biryani"));
    expect(per100gForRef("fdc:1")).toBeUndefined();
    expect(per100gForRef(undefined)).toBeUndefined();
    expect(per100gForRef("dish:nope")).toBeUndefined();
  });
});
