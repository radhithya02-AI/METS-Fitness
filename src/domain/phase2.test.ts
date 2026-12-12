import { describe, expect, it } from "vitest";
import { habit, profile, uuid7, weight, workout } from "../test/fixtures";
import { energyEstimate, suggestTargets } from "./energy";
import { storedSchema } from "./entities";
import { habitDays, habitInput } from "./habit";
import { newId } from "./ids";
import { userProfileInput } from "./profile";
import { parseWith } from "./result";
import { earliestLogDate } from "./time";
import { distanceToM, mToDistance, weightToKg } from "./units";
import { trendChangeKg, weightLogInput, weightSeries } from "./weight";
import { sessionTotals, workoutSessionInput } from "./workout";

describe("newId", () => {
  it("makes valid, unique UUID v7s that sort by creation", () => {
    const ids = Array.from({ length: 50 }, newId);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new Set(ids).size).toBe(50);
    expect([...ids].sort()).toEqual(ids);
  });
});

describe("energyEstimate", () => {
  it("returns age, BMR and TDEE consistent with the suggestion", () => {
    const p = userProfileInput.parse(profile({ birthDate: "1996-12-12", heightCm: 180 }));
    // Mifflin-St Jeor: 10*80 + 6.25*180 - 5*30 + 5 = 1780; moderate x1.55 = 2759.
    expect(energyEstimate(p, 80, "2026-12-12")).toEqual({ age: 30, bmrKcal: 1780, tdeeKcal: 2759 });
    // Losing 0.5 kg/week takes 550 kcal/day off TDEE.
    expect(suggestTargets(p, 80, "2026-12-12").kcal).toBe(2209);
  });
});

describe("sessionTotals", () => {
  it("counts working sets, strength volume and cardio", () => {
    const ex = uuid7();
    const w = workoutSessionInput.parse(workout(ex, {
      exercises: [
        { exerciseId: ex, exerciseKind: "strength", sets: [{ reps: 10, weightKg: 40, isWarmup: true }, { reps: 8, weightKg: 60 }, { reps: 8, weightKg: 60, completed: false }] },
        { exerciseId: ex, exerciseKind: "cardio", sets: [{ durationSec: 1200, distanceM: 3500 }, { durationSec: 300 }] },
      ],
    }));
    expect(sessionTotals(w)).toEqual({ workingSets: 3, volumeKg: 480, cardioSec: 1500, distanceM: 3500 });
  });
});

describe("weightSeries", () => {
  const logs = [weight("2026-12-01", 82), weight("2026-12-03", 81), weight("2026-12-03", 85, { occurredAt: "2026-12-03T20:00:00Z" }), weight("2026-12-10", 80)].map((l) => weightLogInput.parse(l));
  it("gives one point per day with its trailing 7-day trend", () => {
    expect(weightSeries(logs)).toEqual([
      { localDate: "2026-12-01", kg: 82, trendKg: 82 },
      { localDate: "2026-12-03", kg: 81, trendKg: 81.5 },
      { localDate: "2026-12-10", kg: 80, trendKg: 80 },
    ]);
  });
  it("reports the trend change, or null with under two days", () => {
    expect(trendChangeKg(weightSeries(logs))).toBe(-2);
    expect(trendChangeKg(weightSeries(logs.slice(0, 1)))).toBeNull();
    expect(trendChangeKg([])).toBeNull();
  });
});

describe("habitDays", () => {
  it("marks the last 7 days as due and complete", () => {
    const h = habitInput.parse(habit({ kind: "check", target: undefined, schedule: { type: "weekdays", days: [1, 3, 5] } }));
    const logs = [{ id: uuid7(), habitId: h.id, localDate: "2026-12-11", value: 1 }, { id: uuid7(), habitId: uuid7(), localDate: "2026-12-09", value: 1 }];
    const days = habitDays(h, logs, "2026-12-12");
    expect(days.map((d) => d.localDate)).toEqual(["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"]);
    expect(days.filter((d) => d.due).map((d) => d.localDate)).toEqual(["2026-12-07", "2026-12-09", "2026-12-11"]);
    expect(days.filter((d) => d.complete).map((d) => d.localDate)).toEqual(["2026-12-11"]);
  });
});

describe("units for logging", () => {
  it("converts distance and lifted weight both ways", () => {
    expect(distanceToM(3.5, "metric")).toBe(3500);
    expect(distanceToM(1, "imperial")).toBe(1609);
    expect(mToDistance(1609, "imperial")).toBe(1);
    expect(mToDistance(3500, "metric")).toBe(3.5);
    expect(weightToKg(60.004, "metric")).toBe(60);
    expect(weightToKg(135, "imperial")).toBe(61.23);
  });
});

describe("earliestLogDate", () => {
  it("is 365 days before today", () => expect(earliestLogDate("2026-12-12")).toBe("2025-12-12"));
});

describe("storedSchema", () => {
  it("validates the entity plus server fields", () => {
    const server = { userId: uuid7(), version: 1, createdAt: "2026-12-12T00:00:00Z", updatedAt: "2026-12-12T00:00:00Z", deletedAt: null };
    expect(storedSchema("weights").safeParse({ ...weight("2026-12-12", 80), ...server }).success).toBe(true);
    expect(storedSchema("weights").safeParse(weight("2026-12-12", 80)).success).toBe(false);
  });
});

describe("form error wording", () => {
  it("uses plain messages for missing, non-numeric and out-of-range values", () => {
    const r = parseWith(weightLogInput, { ...weight("2026-12-12", 400), weightKg: 400, note: "x".repeat(201) });
    expect(r.ok || r.error.fieldErrors).toMatchObject({ weightKg: ["Must be at most 350."], note: ["Use at most 200 characters."] });
    const missing = parseWith(weightLogInput, { ...weight("2026-12-12", 80), weightKg: undefined });
    expect(missing.ok || missing.error.fieldErrors).toMatchObject({ weightKg: ["Required."] });
    const nan = parseWith(weightLogInput, { ...weight("2026-12-12", 80), weightKg: "heavy" });
    expect(nan.ok || nan.error.fieldErrors).toMatchObject({ weightKg: ["Enter a number."] });
    const low = parseWith(weightLogInput, { ...weight("2026-12-12", 10) });
    expect(low.ok || low.error.fieldErrors).toMatchObject({ weightKg: ["Must be at least 25."] });
    const zero = parseWith(habitInput, habit({ target: 0 }));
    expect(zero.ok || zero.error.fieldErrors).toMatchObject({ target: ["Must be more than 0."] });
    const blank = parseWith(habitInput, habit({ name: "", unit: "abcdefghijklmnopqrstuvwxyz" }));
    expect(blank.ok || blank.error.fieldErrors).toMatchObject({ name: ["Required."], unit: ["Use at most 20 characters."] });
  });
});
