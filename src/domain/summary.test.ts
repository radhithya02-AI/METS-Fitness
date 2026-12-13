import { describe, expect, it } from "vitest";
import { habit, meal, target, uuid7, weight, workout } from "../test/fixtures";
import { ENTITIES, isEntityName } from "./entities";
import { habitInput } from "./habit";
import { mealEntryInput } from "./meal";
import { nutritionTargetInput } from "./profile";
import { daySummary, daySummarySchema } from "./summary";
import { weightLogInput } from "./weight";
import { workoutSessionInput } from "./workout";

const empty = { targets: [], meals: [], workouts: [], weights: [], habits: [], habitLogs: [] };

describe("daySummary", () => {
  it("shows an unlogged day as not logged, not as 0 kcal eaten", () => {
    const s = daySummary({ ...empty, localDate: "2026-12-12" });
    expect(s.nutrition.logged).toBe(false);
    expect(s.nutrition.remainingKcal).toBeNull();
    expect(s.weight).toEqual({ kg: null, trendKg: null });
    expect(daySummarySchema.parse(s)).toEqual(s);
  });

  it("combines every log type for the day", () => {
    const ex = uuid7();
    const water = habitInput.parse(habit());
    const archived = habitInput.parse(habit({ archivedAt: "2026-12-01T00:00:00Z" }));
    const s = daySummary({
      localDate: "2026-12-12",
      targets: [nutritionTargetInput.parse(target())],
      meals: [mealEntryInput.parse(meal()), mealEntryInput.parse(meal({ localDate: "2026-12-11" }))],
      workouts: [workoutSessionInput.parse(workout(ex)), workoutSessionInput.parse(workout(ex, { status: "planned" }))],
      weights: [weightLogInput.parse(weight("2026-12-11", 82)), weightLogInput.parse(weight("2026-12-12", 81))],
      habits: [water, archived],
      habitLogs: [{ id: uuid7(), habitId: water.id, localDate: "2026-12-12", value: 8 }],
    });
    expect(s.nutrition).toMatchObject({ logged: true, totals: { kcal: 300 }, remainingKcal: 1900 });
    expect(s.training).toEqual({ sessions: 1, completedSets: 2, volumeKg: 960 });
    expect(s.weight).toEqual({ kg: 81, trendKg: 81.5 });
    expect(s.habits).toEqual([{ habitId: water.id, name: "Water", kind: "count", target: 8, unit: "glasses", due: true, value: 8, complete: true }]);
  });
});

describe("entity registry", () => {
  it("knows its entities", () => {
    expect(isEntityName("meals")).toBe(true);
    expect(isEntityName("toString")).toBe(false);
    expect(Object.values(ENTITIES).filter((e) => e.dated)).toHaveLength(4);
  });
});
