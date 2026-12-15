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

import { newId } from "@/domain/ids";
import { buildPlan, trainingPlanInput } from "@/domain/training/plan";
import { splitById } from "@/domain/training/splits";
import { workoutSessionInput } from "@/domain/workout";
import { fail, ok } from "@/domain/result";
import { draftToWorkout, workoutToDraft } from "./training/workout-draft";
import { defaultPrefs, ensureExercises, repsLabel, sessionDraft } from "./training/plan-session";
import { draftToPlan, planToDraft } from "./training/plan-draft";

describe("starting a session from the plan", () => {
  const prefs = { daysPerWeek: 4, experience: "intermediate", equipment: "full_gym", focus: "muscle", sessionMinutes: 45 } as const;
  const plan = buildPlan({ id: newId(), split: splitById("upper_lower")!, prefs, mode: "coach", today: "2026-12-14" });
  const day = plan.days[0]!;

  it("reuses catalogue exercises by name and creates the rest", async () => {
    const existing = { id: newId(), name: day.exercises[0]!.name.toUpperCase() };
    const created: string[] = [];
    const r = await ensureExercises(day.exercises.map((e) => e.name), [existing], async (v) => {
      created.push(v.name);
      return ok({ data: { id: v.id, name: v.name } });
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.ids.get(day.exercises[0]!.name)).toBe(existing.id);
    expect(created).toEqual(day.exercises.slice(1).map((e) => e.name));
    expect(r.value.created).toHaveLength(created.length);

    const draft = sessionDraft(day, r.value.ids, "2026-12-14", "18:00");
    expect(draft).toMatchObject({ title: "Upper 1", planDayKey: "U1" });
    expect(draft.exercises[0]!.sets).toHaveLength(day.exercises[0]!.sets);
    expect(draft.exercises[0]!.sets[0]!.reps).toBe(String(day.exercises[0]!.repsMin));
    const w = workoutSessionInput.parse(draftToWorkout(draft, "metric"));
    expect(w.planDayKey).toBe("U1");
    expect(workoutToDraft(w, "metric").planDayKey).toBe("U1");
  });

  it("stops at the first failed create", async () => {
    const r = await ensureExercises(["A", "B"], [], async () => fail("network", "offline"));
    expect(r.ok).toBe(false);
  });

  it("defaults preferences from the plan or the goal", () => {
    expect(defaultPrefs(plan, "gain")).toBe(plan.prefs);
    expect(defaultPrefs(null, "lose").focus).toBe("fat_loss");
    expect(defaultPrefs(null, "gain").focus).toBe("muscle");
    expect(defaultPrefs(null, undefined).focus).toBe("general");
    expect(repsLabel({ repsMin: 5, repsMax: 5 })).toBe("5");
    expect(repsLabel({ repsMin: 8, repsMax: 12 })).toBe("8–12");
  });
});

describe("plan editor drafts", () => {
  const plan = buildPlan({ id: newId(), split: splitById("full_body")!, prefs: defaultPrefs(null, "maintain"), mode: "coach", today: "2026-12-14" });

  it("round-trips a plan and keeps rest times for unchanged exercises", () => {
    const back = trainingPlanInput.parse(draftToPlan(planToDraft(plan), plan));
    expect(back.days).toEqual(plan.days);
  });

  it("drops blank rows, keeps edits and validates them", () => {
    const d = planToDraft(plan);
    d.days[0]!.exercises.push({ id: "x", name: "", sets: "", repsMin: "", repsMax: "" });
    d.days[0]!.exercises[0] = { ...d.days[0]!.exercises[0]!, name: "Front squat", repsMin: "5", repsMax: "8" };
    d.schedule = [null, "B", null, "A", null, null, null];
    const back = trainingPlanInput.parse(draftToPlan(d, plan));
    expect(back.days[0]!.exercises[0]).toEqual({ name: "Front squat", sets: plan.days[0]!.exercises[0]!.sets, repsMin: 5, repsMax: 8 });
    expect(back.days[0]!.exercises).toHaveLength(plan.days[0]!.exercises.length);
    expect(back.schedule[1]).toBe("B");
    d.days[0]!.exercises[0] = { ...d.days[0]!.exercises[0]!, repsMin: "12", repsMax: "8" };
    expect(trainingPlanInput.safeParse(draftToPlan(d, plan)).success).toBe(false);
  });
});

import { progressionFor } from "./training/plan-session";

describe("overload autopilot in plan sessions", () => {
  it("pre-fills next weight and reps from history, in the user's units", () => {
    const prefs = { daysPerWeek: 4, experience: "intermediate", equipment: "full_gym", focus: "muscle", sessionMinutes: 45 } as const;
    const plan = buildPlan({ id: newId(), split: splitById("upper_lower")!, prefs, mode: "coach", today: "2026-12-14" });
    const day = plan.days[0]!;
    const bench = { id: newId(), name: day.exercises[0]!.name };
    const past = workoutSessionInput.parse({
      id: newId(), localDate: "2026-12-10", occurredAt: "2026-12-10T10:00:00Z", status: "completed",
      exercises: [{ exerciseId: bench.id, exerciseKind: "strength", sets: [{ reps: 10, weightKg: 60 }, { reps: 10, weightKg: 60 }, { reps: 10, weightKg: 60 }] }],
    });
    const prog = progressionFor(plan, [bench], [past]);
    expect(prog.get(bench.name)).toMatchObject({ weightKg: 62.5, reps: 6, action: "add_load" });
    expect(prog.size).toBe(1);
    const ids = new Map(day.exercises.map((e) => [e.name, e.name === bench.name ? bench.id : newId()]));
    const d = sessionDraft(day, ids, "2026-12-14", "18:00", prog, "imperial");
    expect(d.exercises[0]!.sets[0]).toMatchObject({ reps: "6", weight: "137.8" });
    expect(d.exercises[1]!.sets[0]).toMatchObject({ reps: String(day.exercises[1]!.repsMin), weight: "" });
  });
});

describe("amountLabel", () => {
  it("pluralizes count units only", async () => {
    const { amountLabel } = await import("./forms");
    expect(amountLabel(2, "piece")).toBe("2 pieces");
    expect(amountLabel(1, "bowl")).toBe("1 bowl");
    expect(amountLabel(2, "tsp")).toBe("2 tsp");
    expect(amountLabel(150, "g")).toBe("150 g");
  });
});
