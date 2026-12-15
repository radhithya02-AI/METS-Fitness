import { describe, expect, it } from "vitest";
import { habitInput } from "@/domain/habit";
import { mealEntryInput } from "@/domain/meal";
import { nutritionTargetInput, userProfileInput } from "@/domain/profile";
import { weightLogInput } from "@/domain/weight";
import { workoutSessionInput } from "@/domain/workout";
import { profile, uuid7 } from "@/test/fixtures";
import { fmt, formatDay, macroKcalOf, num, str, timeOf, toInstant } from "./forms";
import { draftToMeal, emptyItem, mealToDraft, mealTypeAt, newMealDraft, editItem, withAssistItems } from "./nutrition/meal-draft";
import { switchUnits, draftToProfile, draftToTarget, EMPTY_TARGET, newProfileDraft, profileToDraft, targetToDraft } from "./profile/profile-draft";
import { draftToHabit, draftToWeight, newHabitDraft, newWeightDraft, weightToDraft } from "./progress/progress-draft";
import { draftToWorkout, emptySet, newWorkoutDraft, nextSet, withAssistExercises, workoutToDraft } from "./training/workout-draft";

describe("form helpers", () => {
  it("parses and shows numbers", () => {
    expect([num(""), num(" "), num("abc"), num("1.5"), num("0")]).toEqual([undefined, undefined, undefined, 1.5, 0]);
    expect([str(undefined), str(null), str(0), str(2.5)]).toEqual(["", "", "0", "2.5"]);
    expect(fmt(1234.56)).toMatch(/1.?234\.6/);
  });
  it("reads a decimal comma from phone keypads, but not an ambiguous thousands comma", () => {
    expect([num("72,5"), num(" 0,25 "), num("-0,5"), num("0,1255"), num("1,500"), num("1,2,3")]).toEqual([72.5, 0.25, -0.5, 0.1255, undefined, undefined]);
  });
  it("shows the year only for other years", () => {
    expect(formatDay("2026-12-13", "2026-12-13")).not.toMatch(/2026/);
    expect(formatDay("2025-12-13", "2026-12-13")).toMatch(/2025/);
    expect(formatDay("1995-06-15")).toMatch(/1995/);
    expect(formatDay("")).toBe("");
  });
  it("round-trips a local time through an instant", () => {
    expect(timeOf(toInstant("2026-12-12", "07:30"))).toBe("07:30");
    expect(timeOf(toInstant("2026-12-12", ""))).toBe("12:00");
    expect(toInstant("", "07:30")).toBe("");
    // A cleared date field reaches validation as field errors instead of throwing on submit.
    const cleared = mealEntryInput.safeParse(draftToMeal(newMealDraft("", "07:30")));
    expect(cleared.success).toBe(false);
    expect(cleared.error?.issues.map((i) => i.path[0])).toEqual(expect.arrayContaining(["localDate", "occurredAt"]));
  });
});

describe("meal drafts", () => {
  it("guesses the meal from the time", () => {
    expect(["07:00", "12:30", "19:00", "23:30", "16:30"].map(mealTypeAt)).toEqual(["breakfast", "lunch", "dinner", "snack", "snack"]);
  });
  it("fills grams and kcal from amount and macros, and validates", () => {
    const d = newMealDraft("2026-12-10", "08:00");
    d.items = [{ ...emptyItem(), name: "Oats", quantity: "80", proteinG: "10.5", carbsG: "54", fatG: "5.5" }];
    expect(macroKcalOf(d.items[0]!)).toBe(308);
    const meal = mealEntryInput.parse(draftToMeal(d));
    expect(meal).toMatchObject({ localDate: "2026-12-10", mealType: "breakfast", items: [{ grams: 80, kcal: 308 }] });
    expect(mealToDraft(meal)).toMatchObject({ id: d.id, time: "08:00", items: [{ grams: "80", kcal: "308" }] });
  });
  it("leaves grams for the schema to require when the unit isn't a weight", () => {
    const d = newMealDraft("2026-12-10", "08:00");
    d.items = [{ ...emptyItem(), name: "Egg", quantity: "2", unit: "piece", proteinG: "12" }];
    d.note = "  ";
    const r = mealEntryInput.safeParse(draftToMeal(d));
    expect(r.success).toBe(false);
    expect(macroKcalOf(d.items[0]!)).toBeUndefined();
    expect(draftToMeal({ ...d, note: " ok " })).toMatchObject({ note: "ok" });
  });
});

describe("workout drafts", () => {
  const ex = uuid7();
  it("converts imperial sets and duration, and back", () => {
    const d = newWorkoutDraft("2026-12-12", "18:00");
    d.durationMin = "45";
    d.title = " Push ";
    d.notes = "felt good";
    d.exercises = [
      { exerciseId: ex, exerciseKind: "strength", sets: [{ ...emptySet(), reps: "5", weight: "135", rpe: "8" }, { ...emptySet(), reps: "5" }] },
      { exerciseId: ex, exerciseKind: "cardio", sets: [{ ...emptySet(), minutes: "20", distance: "2", reps: "9" }] },
      { exerciseId: ex, exerciseKind: "mobility", sets: [{ ...emptySet(), minutes: "10", distance: "1" }] },
    ];
    const w = workoutSessionInput.parse(draftToWorkout(d, "imperial"));
    expect(w.title).toBe("Push");
    expect(Date.parse(w.endedAt!) - Date.parse(w.occurredAt)).toBe(45 * 60_000);
    expect(w.exercises[0]!.sets[0]).toMatchObject({ reps: 5, weightKg: 61.23, rpe: 8 });
    expect(w.exercises[0]!.sets[1]!.weightKg).toBeUndefined();
    expect(w.exercises[1]!.sets[0]).toMatchObject({ durationSec: 1200, distanceM: 3219 });
    expect(w.exercises[1]!.sets[0]!.reps).toBeUndefined();
    expect(w.exercises[2]!.sets[0]).toEqual({ durationSec: 600, isWarmup: false, completed: true });

    const back = workoutToDraft(w, "imperial");
    expect(back).toMatchObject({ durationMin: "45", time: "18:00", title: "Push" });
    expect(back.exercises[0]!.sets[0]).toMatchObject({ reps: "5", weight: "135", rpe: "8" });
    expect(back.exercises[1]!.sets[0]).toMatchObject({ minutes: "20", distance: "2" });
  });
  it("copies the last set for the next one", () => {
    expect(nextSet([])).toEqual(emptySet());
    expect(nextSet([{ ...emptySet(), reps: "8", weight: "60", isWarmup: true, completed: false }])).toMatchObject({ reps: "8", weight: "60", isWarmup: false, completed: true });
  });
  it("omits optional fields left blank", () => {
    const w = workoutSessionInput.parse(draftToWorkout(newWorkoutDraft("2026-12-12", "18:00"), "metric"));
    expect(w).not.toHaveProperty("endedAt");
    expect(workoutToDraft(w, "metric").durationMin).toBe("");
  });
});

describe("weight and habit drafts", () => {
  it("converts imperial weigh-ins and back", () => {
    const d = { ...newWeightDraft("2026-12-12", "07:00"), weight: "180.4", waist: "34", bodyFatPct: "18", note: " am " };
    const w = weightLogInput.parse(draftToWeight(d, "imperial"));
    expect(w).toMatchObject({ weightKg: 81.83, waistCm: 86.4, bodyFatPct: 18, note: "am" });
    expect(weightToDraft(w, "imperial")).toMatchObject({ weight: "180.4", waist: "34", time: "07:00" });
    const metric = weightLogInput.parse(draftToWeight({ ...newWeightDraft("2026-12-12", "07:00"), weight: "80", waist: "90" }, "metric"));
    expect(metric).toMatchObject({ weightKg: 80, waistCm: 90 });
    expect(weightToDraft(metric, "metric")).toMatchObject({ weight: "80", waist: "90", bodyFatPct: "" });
    // Editing keeps the stored 0.01 kg precision instead of the 0.1 shown in lists.
    expect(weightToDraft({ ...metric, weightKg: 72.25 }, "metric").weight).toBe("72.25");
    expect(weightToDraft({ ...metric, waistCm: undefined }, "metric").waist).toBe("");
  });
  it("builds each schedule type", () => {
    const base = { ...newHabitDraft(), name: "Water" };
    expect(habitInput.parse(draftToHabit(base)).schedule).toEqual({ type: "daily" });
    expect(habitInput.parse(draftToHabit({ ...base, scheduleType: "weekdays", days: [5, 1] })).schedule).toEqual({ type: "weekdays", days: [1, 5] });
    expect(habitInput.parse(draftToHabit({ ...base, scheduleType: "times_per_week", times: "3" })).schedule).toEqual({ type: "times_per_week", times: 3 });
    expect(habitInput.parse(draftToHabit({ ...base, kind: "count", target: "8", unit: " glasses " }))).toMatchObject({ target: 8, unit: "glasses" });
    expect(habitInput.safeParse(draftToHabit({ ...base, kind: "count", target: "" })).success).toBe(false);
  });
});

describe("profile and target drafts", () => {
  it("round-trips an imperial profile and signs the rate from the goal", () => {
    const p = userProfileInput.parse(profile({ unitSystem: "imperial", heightCm: 177.8, goal: "lose", goalRateKgPerWeek: -0.45 }));
    const d = profileToDraft(p);
    expect(d).toMatchObject({ height: "70", rate: "0.99" });
    expect(userProfileInput.parse(draftToProfile(d))).toMatchObject({ heightCm: 177.8, goalRateKgPerWeek: -0.45 });
    expect(userProfileInput.parse(draftToProfile({ ...d, goal: "gain", rate: "0.5" })).goalRateKgPerWeek).toBe(0.23);
    expect(userProfileInput.parse(draftToProfile({ ...d, goal: "maintain", rate: "" })).goalRateKgPerWeek).toBe(0);
    expect(userProfileInput.parse(draftToProfile({ ...d, unitSystem: "metric", height: "175", goal: "lose", rate: "-0.5" })).goalRateKgPerWeek).toBe(-0.5);
  });
  it("converts height and rate when the units change", () => {
    const d = { ...newProfileDraft("UTC"), height: "180", goal: "lose" as const, rate: "0.5" };
    expect(switchUnits(d, "imperial")).toMatchObject({ unitSystem: "imperial", height: "70.9", rate: "1.1" });
    expect(switchUnits(switchUnits(d, "imperial"), "metric")).toMatchObject({ height: "180.1", rate: "0.5" });
    expect(switchUnits({ ...d, height: "", rate: "" }, "imperial")).toMatchObject({ height: "", rate: "" });
    expect(switchUnits(d, "metric")).toBe(d);
  });
  it("reports every missing field on a new profile", () => {
    const r = userProfileInput.safeParse(draftToProfile({ ...newProfileDraft("UTC"), goal: "lose", rate: "" }));
    expect(r.success).toBe(false);
    expect(Object.keys(r.error!.flatten().fieldErrors).sort()).toEqual(["birthDate", "displayName", "goalRateKgPerWeek", "heightCm", "sexForEnergyCalc"]);
    expect(draftToProfile({ ...newProfileDraft("UTC"), height: "180" })).toMatchObject({ heightCm: 180 });
  });
  it("edits the same-day target instead of adding another", () => {
    const d = targetToDraft({ kcal: 2200, proteinG: 150, carbsG: 230, fatG: 75 });
    expect(macroKcalOf(d)).toBe(2195);
    expect(macroKcalOf(EMPTY_TARGET)).toBeUndefined();
    const same = { id: uuid7() };
    expect(nutritionTargetInput.parse(draftToTarget(d, "manual", "2026-12-12", same))).toMatchObject({ id: same.id, effectiveFrom: "2026-12-12", mode: "manual" });
    expect((draftToTarget(d, "computed", "2026-12-12") as { id: string }).id).not.toBe(same.id);
  });
});

describe("assistant results in drafts", () => {
  it("adds foods as editable rows: database nutrients filled, unmatched ones left blank, marked ai_parsed", () => {
    const d = newMealDraft("2026-12-12", "08:00");
    const filled = withAssistItems(d, [
      { name: "Egg", quantity: 2, unit: "piece", grams: 92, confidence: 0.9, nutrients: { kcal: 180, proteinG: 12.5, carbsG: 0.7, fatG: 13.6 }, foodRefId: "fdc:2", matchedName: "Egg, fried" },
      { name: "Sauce", quantity: 1, unit: "serving", grams: 15, confidence: 0.3, nutrients: null },
    ]);
    expect(filled.items).toHaveLength(2); // the untouched blank row is replaced
    expect(filled.items[0]).toMatchObject({ kcal: "180", proteinG: "12.5", foodRefId: "fdc:2", matchedName: "Egg, fried" });
    expect(filled.items[1]).toMatchObject({ name: "Sauce", grams: "15", kcal: "", proteinG: "" });
    const saved = mealEntryInput.parse(draftToMeal({ ...filled, items: [filled.items[0]!] }));
    expect(saved).toMatchObject({ source: "ai_parsed", items: [{ foodRefId: "fdc:2", kcal: 180 }] });
    expect(mealToDraft(saved)).toMatchObject({ source: "ai_parsed", items: [{ foodRefId: "fdc:2" }] });
  });

  it("rescales a matched food when its weight changes, and drops the match when the food or nutrients are edited by hand", () => {
    const per100g = { kcal: 196, proteinG: 13.6, carbsG: 0.8, fatG: 14.8 };
    const [egg] = withAssistItems(newMealDraft("2026-12-12", "08:00"), [
      { name: "Egg", quantity: 2, unit: "piece", grams: 92, confidence: 0.9, nutrients: { kcal: 180, proteinG: 12.5, carbsG: 0.7, fatG: 13.6 }, foodRefId: "fdc:2", matchedName: "Egg, fried", per100g },
    ]).items as [ReturnType<typeof emptyItem>];
    expect(editItem(egg, { grams: "184" })).toMatchObject({ grams: "184", kcal: "361", proteinG: "25", fatG: "27.2", foodRefId: "fdc:2" });
    expect(editItem(egg, { grams: "" })).toMatchObject({ grams: "", kcal: "180" });
    expect(editItem(egg, { quantity: "3" })).toMatchObject({ quantity: "3", foodRefId: "fdc:2" });
    const renamed = editItem(egg, { name: "Duck egg" });
    expect(renamed).not.toHaveProperty("foodRefId");
    expect(renamed).not.toHaveProperty("per100g");
    expect(editItem(egg, { kcal: "200" })).not.toHaveProperty("matchedName");
    expect(editItem(emptyItem(), { grams: "50" })).toMatchObject({ grams: "50", kcal: "" });
  });

  it("appends exercises after existing ones, converting sets to the user's units", () => {
    const ex = uuid7();
    const d = { ...newWorkoutDraft("2026-12-12", "18:00"), exercises: [{ exerciseId: ex, exerciseKind: "strength" as const, sets: [{ ...emptySet(), reps: "8" }] }] };
    const filled = withAssistExercises(d, [{ exerciseId: ex, exerciseKind: "cardio", sets: [{ durationSec: 1200, distanceM: 3219 }] }, { exerciseId: ex, exerciseKind: "strength", sets: [{ reps: 5, weightKg: 102.06 }] }], "imperial");
    expect(filled.source).toBe("ai_parsed");
    expect(filled.exercises).toHaveLength(3);
    expect(filled.exercises[1]!.sets[0]).toMatchObject({ minutes: "20", distance: "2" });
    expect(filled.exercises[2]!.sets[0]).toMatchObject({ reps: "5", weight: "225" });
    expect(workoutSessionInput.parse(draftToWorkout(filled, "imperial")).source).toBe("ai_parsed");
  });
});
