import { describe, expect, it } from "vitest";
import { habitInput } from "@/domain/habit";
import { mealEntryInput } from "@/domain/meal";
import { nutritionTargetInput, userProfileInput } from "@/domain/profile";
import { weightLogInput } from "@/domain/weight";
import { workoutSessionInput } from "@/domain/workout";
import { profile, uuid7 } from "@/test/fixtures";
import { fmt, macroKcalOf, num, str, timeOf, toInstant } from "./forms";
import { draftToMeal, emptyItem, mealToDraft, mealTypeAt, newMealDraft } from "./nutrition/meal-draft";
import { switchUnits, draftToProfile, draftToTarget, EMPTY_TARGET, newProfileDraft, profileToDraft, targetToDraft } from "./profile/profile-draft";
import { draftToHabit, draftToWeight, newHabitDraft, newWeightDraft, weightToDraft } from "./progress/progress-draft";
import { draftToWorkout, emptySet, newWorkoutDraft, nextSet, workoutToDraft } from "./training/workout-draft";

describe("form helpers", () => {
  it("parses and shows numbers", () => {
    expect([num(""), num(" "), num("abc"), num("1.5"), num("0")]).toEqual([undefined, undefined, undefined, 1.5, 0]);
    expect([str(undefined), str(null), str(0), str(2.5)]).toEqual(["", "", "0", "2.5"]);
    expect(fmt(1234.56)).toMatch(/1.?234\.6/);
  });
  it("round-trips a local time through an instant", () => {
    expect(timeOf(toInstant("2026-12-12", "07:30"))).toBe("07:30");
    expect(timeOf(toInstant("2026-12-12", ""))).toBe("12:00");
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
