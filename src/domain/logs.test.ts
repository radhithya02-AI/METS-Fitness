import { describe, expect, it } from "vitest";
import { habit, meal, uuid7, weight, workout } from "../test/fixtures";
import { checkHabitLogValue, habitInput, habitLogInput, isComplete, isDueOn } from "./habit";
import { mealEntryInput, mealWarnings, sumMacros } from "./meal";
import { displayWeight, inToCm, kgToLb, lbToKg, cmToIn } from "./units";
import { dailyWeights, trendOn, weightLogInput, weightWarnings } from "./weight";
import { sessionVolumeKg, workoutSessionInput } from "./workout";

describe("meals", () => {
  it("rounds macros to one decimal and sums items", () => {
    const m = mealEntryInput.parse(meal({ items: [
      { name: "A", quantity: 1, unit: "piece", grams: 50, kcal: 100, proteinG: 1.04, carbsG: 20, fatG: 1 },
      { name: "B", quantity: 1, unit: "piece", grams: 50, kcal: 100, proteinG: 2.02, carbsG: 20, fatG: 1 },
    ] }));
    expect(sumMacros(m.items)).toEqual({ kcal: 200, proteinG: 3, carbsG: 40, fatG: 2 });
    expect(m.source).toBe("manual");
  });
  it.each([[{ items: [] }], [{ mealType: "brunch" }], [{ localDate: "2026-02-30" }], [{ occurredAt: "yesterday" }]])("rejects %o", (over) =>
    expect(mealEntryInput.safeParse(meal(over)).success).toBe(false));
  it("flags macro mismatches over 15% but not small items", () => {
    const m = mealEntryInput.parse(meal({ items: [
      { name: "Mismatch", quantity: 1, unit: "serving", grams: 100, kcal: 500, proteinG: 10, carbsG: 10, fatG: 5 },
      { name: "Tiny", quantity: 1, unit: "g", grams: 1, kcal: 20, proteinG: 0, carbsG: 0, fatG: 0 },
      { name: "Fine", quantity: 1, unit: "g", grams: 80, kcal: 300, proteinG: 10.5, carbsG: 54, fatG: 5.5 },
    ] }));
    expect(mealWarnings(m)).toEqual([expect.objectContaining({ code: "macro_mismatch", path: "items.0" })]);
  });
});

describe("workouts", () => {
  const ex = uuid7();
  it("counts volume from working strength sets only", () => {
    const w = workoutSessionInput.parse(workout(ex, { exercises: [
      ...workout(ex).exercises,
      { exerciseId: ex, exerciseKind: "strength", sets: [{ reps: 5, weightKg: 100, completed: false }] },
      { exerciseId: ex, exerciseKind: "cardio", sets: [{ durationSec: 600 }] },
    ] }));
    expect(sessionVolumeKg(w)).toBe(960);
  });
  it("requires reps for strength and duration or distance for cardio", () => {
    const strength = workoutSessionInput.safeParse(workout(ex, { exercises: [{ exerciseId: ex, exerciseKind: "strength", sets: [{ weightKg: 60 }] }] }));
    const cardio = workoutSessionInput.safeParse(workout(ex, { exercises: [{ exerciseId: ex, exerciseKind: "cardio", sets: [{ reps: 3 }] }] }));
    expect(strength.success).toBe(false);
    expect(cardio.success).toBe(false);
  });
  it("keeps weights entered in pounds exact", () => {
    const w = workoutSessionInput.parse(workout(ex, { exercises: [{ exerciseId: ex, exerciseKind: "strength", sets: [{ reps: 5, weightKg: lbToKg(135) }] }] }));
    expect(displayWeight(w.exercises[0]!.sets[0]!.weightKg!, "imperial")).toEqual({ value: 135, unit: "lb" });
  });
  it("guards session end times", () => {
    expect(workoutSessionInput.safeParse(workout(ex, { endedAt: "2026-12-12T11:00:00Z" })).success).toBe(false);
    expect(workoutSessionInput.safeParse(workout(ex, { endedAt: "2026-12-12T19:00:00Z" })).success).toBe(false);
    expect(workoutSessionInput.safeParse(workout(ex, { endedAt: "2026-12-12T13:15:00Z" })).success).toBe(true);
  });
  it("rejects RPE off the half-point scale", () => {
    expect(workoutSessionInput.safeParse(workout(ex, { exercises: [{ exerciseId: ex, exerciseKind: "strength", sets: [{ reps: 5, rpe: 7.3 }] }] })).success).toBe(false);
  });
});

describe("weights", () => {
  const logs = [
    weightLogInput.parse(weight("2026-12-10", 82)),
    weightLogInput.parse(weight("2026-12-11", 81.6)),
    weightLogInput.parse(weight("2026-12-11", 82.4, { occurredAt: "2026-12-11T14:00:00Z" })),
    weightLogInput.parse(weight("2026-12-01", 90)),
  ];
  it("uses the earliest reading per day, sorted", () => {
    expect([...dailyWeights(logs)]).toEqual([["2026-12-01", 90], ["2026-12-10", 82], ["2026-12-11", 81.6]]);
  });
  it("averages the trailing 7 days", () => {
    const daily = dailyWeights(logs);
    expect(trendOn("2026-12-11", daily)).toBe(81.8);
    expect(trendOn("2026-11-20", daily)).toBeNull();
  });
  it("warns on a jump over 2 kg from yesterday", () => {
    const daily = dailyWeights(logs);
    expect(weightWarnings(weightLogInput.parse(weight("2026-12-12", 84)), daily)).toHaveLength(1);
    expect(weightWarnings(weightLogInput.parse(weight("2026-12-12", 82)), daily)).toEqual([]);
    expect(weightWarnings(weightLogInput.parse(weight("2026-12-05", 95)), daily)).toEqual([]);
  });
  it("rejects impossible values", () => expect(weightLogInput.safeParse(weight("2026-12-12", 400)).success).toBe(false));
});

describe("habits", () => {
  it("requires a target for count habits", () => expect(habitInput.safeParse(habit({ target: undefined })).success).toBe(false));
  it("rejects duplicate weekdays", () => expect(habitInput.safeParse(habit({ schedule: { type: "weekdays", days: [1, 1] } })).success).toBe(false));
  it("knows due days and completion", () => {
    const weekdays = habitInput.parse(habit({ schedule: { type: "weekdays", days: [1, 3] } }));
    expect(isDueOn(weekdays, "2026-12-14")).toBe(true);
    expect(isDueOn(weekdays, "2026-12-13")).toBe(false);
    const check = habitInput.parse(habit({ kind: "check", target: undefined }));
    expect(isComplete(check, 1)).toBe(true);
    expect(isComplete(weekdays, 7)).toBe(false);
    expect(isComplete(weekdays, 8)).toBe(true);
  });
  it("checks log values against the habit", () => {
    const check = habitInput.parse(habit({ kind: "check", target: undefined }));
    const log = (value: number) => habitLogInput.parse({ id: uuid7(), habitId: check.id, localDate: "2026-12-12", value });
    expect(checkHabitLogValue(check, log(1)).ok).toBe(true);
    expect(checkHabitLogValue(check, log(3)).ok).toBe(false);
    expect(checkHabitLogValue({ ...check, archivedAt: "2026-12-01T00:00:00Z" }, log(1)).ok).toBe(false);
  });
});

describe("units", () => {
  it("round-trips imperial values", () => {
    for (const lb of [99.9, 135, 185.5, 225, 315.2]) expect(displayWeight(lbToKg(lb), "imperial").value).toBe(lb);
    expect(displayWeight(61.24, "metric")).toEqual({ value: 61.2, unit: "kg" });
    expect(kgToLb(1)).toBeCloseTo(2.2046);
    expect(inToCm(70)).toBe(177.8);
    expect(cmToIn(177.8)).toBeCloseTo(70);
  });
});
