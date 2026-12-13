import { describe, expect, it } from "vitest";
import type { DaySummary } from "@/domain/summary";
import { coachingFacts } from "./facts";

const day = (localDate: string, over: Partial<DaySummary> = {}): DaySummary => ({
  localDate,
  nutrition: { logged: false, totals: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 }, target: null, remainingKcal: null },
  training: { sessions: 0, completedSets: 0, volumeKg: 0 },
  weight: { kg: null, trendKg: null },
  habits: [],
  ...over,
});

describe("coachingFacts", () => {
  it("states 'nothing logged' instead of zeros, and leaves out missing data", () => {
    const today = day("2026-12-12");
    expect(coachingFacts(today, [today], "metric")).toEqual([
      { id: "meals_logged_today", label: "Meals logged today", value: 0, unit: "meals" },
      { id: "days_logged_7d", label: "Days with meals logged, last 7 days", value: 0, unit: "days" },
      { id: "sessions_7d", label: "Workouts, last 7 days", value: 0, unit: "workouts" },
    ]);
  });

  it("covers today, targets, training, habits and 7-day averages and trend, in the user's units", () => {
    const logged = (kcal: number, proteinG: number) => ({ logged: true, totals: { kcal, proteinG, carbsG: 200, fatG: 60 }, target: { kcal: 2200, proteinG: 150, carbsG: 230, fatG: 75 }, remainingKcal: 2200 - kcal });
    const first = day("2026-12-06", { nutrition: logged(2000, 120), weight: { kg: 81, trendKg: 81 } });
    const today = day("2026-12-12", {
      nutrition: logged(1500, 101),
      training: { sessions: 1, completedSets: 12, volumeKg: 4000 },
      weight: { kg: 80, trendKg: 80.5 },
      habits: [{ habitId: "h1", name: "Water", kind: "count", target: 8, due: true, value: 8, complete: true }, { habitId: "h2", name: "Walk", kind: "check", due: true, value: 0, complete: false }, { habitId: "h3", name: "Yoga", kind: "check", due: false, value: 0, complete: false }],
    });
    const facts = coachingFacts(today, [first, day("2026-12-07"), today], "imperial");
    expect(facts.find((f) => f.id === "weight_trend_down")?.label).toBe("Weight trend lost since 2026-12-06");
    const byId = Object.fromEntries(coachingFacts(today, [first, day("2026-12-07"), today], "imperial").map((f) => [f.id, `${f.value} ${f.unit}`]));
    expect(byId).toEqual({
      kcal_today: "1500 kcal",
      protein_today: "101 g",
      carbs_today: "200 g",
      fat_today: "60 g",
      kcal_remaining: "700 kcal",
      kcal_target: "2200 kcal",
      protein_target: "150 g",
      sets_today: "12 sets",
      volume_today: "8818.5 lb",
      weight_today: "176.4 lb",
      weight_trend: "177.5 lb",
      habits_due_today: "2 habits",
      habits_done_today: "1 habits",
      days_logged_7d: "2 days",
      avg_kcal_7d: "1750 kcal",
      avg_protein_7d: "111 g",
      sessions_7d: "1 workouts",
      weight_trend_down: "1.1 lb",
    });
  });

  it("never sends a negative number: direction goes in the label", () => {
    const over = { logged: true, totals: { kcal: 2500, proteinG: 1, carbsG: 1, fatG: 1 }, target: { kcal: 2200, proteinG: 150, carbsG: 230, fatG: 75 }, remainingKcal: -300 };
    const ids = (a: number, b: number) =>
      coachingFacts(day("2026-12-12", { nutrition: over, weight: { kg: null, trendKg: b } }), [day("2026-12-06", { weight: { kg: null, trendKg: a } })], "metric");
    const up = ids(80, 80.5);
    expect(up).toContainEqual(expect.objectContaining({ id: "kcal_over_target", value: 300 }));
    expect(up).toContainEqual(expect.objectContaining({ id: "weight_trend_up", value: 0.5 }));
    expect(ids(80, 80)).toContainEqual(expect.objectContaining({ id: "weight_trend_steady", value: 0 }));
    expect(up.every((f) => f.value >= 0)).toBe(true);
  });
});
