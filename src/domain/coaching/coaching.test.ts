import { describe, expect, it } from "vitest";
import { meal, weight, workout } from "../../test/fixtures";
import { newId } from "../ids";
import { mealEntryInput } from "../meal";
import { addDays } from "../time";
import { buildPlan } from "../training/plan";
import { splitById } from "../training/splits";
import { weightLogInput } from "../weight";
import { workoutSessionInput } from "../workout";
import { measuredTdee } from "./adaptive";
import { coachBrief, type BriefInputs } from "./brief";
import { dayTarget } from "./day-target";
import { closeTheGap, nextMealGap } from "./gap";
import { historyFor, nextTarget } from "./overload";

const base = { kcal: 2000, proteinG: 160, carbsG: 200, fatG: 62 };
const prefs = { daysPerWeek: 4, experience: "intermediate", equipment: "full_gym", focus: "muscle", sessionMinutes: 60 } as const;
const plan = buildPlan({ id: newId(), split: splitById("upper_lower")!, prefs, mode: "coach", today: "2026-12-14" });
const MON = "2026-12-14";

describe("dayTarget", () => {
  it("moves carbs onto training days and keeps the weekly total", () => {
    const week = Array.from({ length: 7 }, (_, i) => dayTarget(base, plan, addDays(MON, i)));
    expect(week.map((d) => d.kind)).toEqual(["training", "training", "rest", "training", "training", "rest", "rest"]);
    expect(week[0]).toMatchObject({ dayName: "Upper 1", carbShiftG: 50, carbsG: 250, kcal: 2200, proteinG: 160, fatG: 62 });
    const weekly = week.reduce((s, d) => s + d.kcal, 0);
    expect(Math.abs(weekly - 7 * base.kcal)).toBeLessThanOrEqual(12);
    for (const d of week) expect(d.proteinG).toBe(160);
  });

  it("never takes rest days below half their carbs", () => {
    const sixDay = buildPlan({ id: newId(), split: splitById("ppl")!, prefs: { ...prefs, daysPerWeek: 6 }, mode: "coach", today: MON });
    const low = { ...base, carbsG: 60 };
    expect(dayTarget(low, sixDay, addDays(MON, 6)).carbsG).toBeGreaterThanOrEqual(30);
  });

  it("stays flat without a plan or without rest days", () => {
    expect(dayTarget(base, null, MON)).toMatchObject({ kind: "flat", kcal: 2000, carbShiftG: 0 });
    expect(dayTarget(base, { ...plan, schedule: ["U1", "L1", "U2", "L2", "U1", "L1", "U2"] }, MON).kind).toBe("flat");
  });
});

describe("nextTarget (double progression)", () => {
  const range = { repsMin: 6, repsMax: 10 };
  const h = (...sessions: [number, number[]][]) => sessions.map(([kg, reps], i) => ({ localDate: `2026-12-0${i + 1}`, sets: reps.map((r) => ({ reps: r, weightKg: kg })) }));

  it("adds the smallest plate jump once every set reaches the top", () => {
    expect(nextTarget("Barbell bench press", h([60, [10, 10, 10]]), range)).toMatchObject({ weightKg: 62.5, reps: 6, action: "add_load" });
    expect(nextTarget("Back squat", h([100, [10, 10, 11]]), range)).toMatchObject({ weightKg: 105, action: "add_load" });
    expect(nextTarget("Dumbbell curl", h([8, [12, 12]]), range)!.weightKg).toBe(9);
  });

  it("adds reps until then, and holds when below the range", () => {
    expect(nextTarget("Barbell row", h([50, [10, 8, 7]]), range)).toMatchObject({ weightKg: 50, reps: 8, action: "add_reps" });
    expect(nextTarget("Barbell row", h([50, [7, 5]]), range)).toMatchObject({ weightKg: 50, reps: 6, action: "repeat" });
  });

  it("deloads 10% after two sessions below the range", () => {
    expect(nextTarget("Overhead press", h([40, [5, 4]], [40, [5, 5]]), range)).toMatchObject({ weightKg: 36, reps: 6, action: "deload" });
  });

  it("progresses bodyweight moves by reps, uses the heaviest sets, and needs history", () => {
    expect(nextTarget("Push-up", h([0, [12, 10]]), range)).toMatchObject({ weightKg: 0, reps: 11, action: "add_reps" });
    expect(nextTarget("Push-up", h([0, [15, 15]]), { repsMin: 8, repsMax: 15 })).toMatchObject({ reps: 16, action: "add_reps" });
    expect(nextTarget("Bench", [{ localDate: "x", sets: [{ reps: 12, weightKg: 40 }, { reps: 6, weightKg: 60 }] }], range)).toMatchObject({ weightKg: 60, reps: 7 });
    expect(nextTarget("Bench", [], range)).toBeNull();
  });

  it("reads history from completed workouts, skipping warm-ups and other exercises", () => {
    const ex = newId();
    const w1 = workoutSessionInput.parse(workout(ex, { localDate: "2026-12-10", occurredAt: "2026-12-10T10:00:00Z" }));
    const w0 = workoutSessionInput.parse(workout(ex, { localDate: "2026-12-08", occurredAt: "2026-12-08T10:00:00Z", status: "planned" }));
    const other = workoutSessionInput.parse(workout(newId(), { localDate: "2026-12-11", occurredAt: "2026-12-11T10:00:00Z" }));
    const hist = historyFor(ex, [other, w1, w0]);
    expect(hist).toEqual([{ localDate: "2026-12-10", sets: [{ reps: 8, weightKg: 60 }, { reps: 8, weightKg: 60 }] }]);
  });
});

describe("closeTheGap", () => {
  it("fills a protein-heavy gap with protein foods", () => {
    const ideas = closeTheGap({ kcal: 500, proteinG: 45, carbsG: 30, fatG: 15 });
    expect(ideas).toHaveLength(3);
    for (const i of ideas) {
      expect(i.nutrition.proteinG).toBeGreaterThanOrEqual(30);
      expect(i.nutrition.kcal).toBeLessThanOrEqual(650);
      expect(i.fit).toBeGreaterThan(50);
    }
    expect(ideas[0]!.fit).toBeGreaterThanOrEqual(ideas[2]!.fit);
  });

  it("respects the diet", () => {
    const veg = closeTheGap({ kcal: 600, proteinG: 50, carbsG: 50, fatG: 20 }, "veg");
    expect(veg.map((i) => i.text).join(" ")).not.toMatch(/egg|chicken|tuna|fish/);
    const egg = closeTheGap({ kcal: 300, proteinG: 25, carbsG: 0, fatG: 15 }, "eggetarian", 22 * 22);
    expect(egg.some((i) => /egg/.test(i.text))).toBe(true);
    expect(egg.some((i) => /chicken/.test(i.text))).toBe(false);
  });

  it("sizes the next meal by the time of day", () => {
    const gap = { kcal: 1500, proteinG: 150, carbsG: 150, fatG: 45 };
    expect(nextMealGap(gap, 9).kcal).toBe(500);
    expect(nextMealGap(gap, 13).proteinG).toBe(75);
    expect(nextMealGap(gap, 19)).toEqual(gap);
  });

  it("stays quiet when the day is nearly done", () => {
    expect(closeTheGap({ kcal: 80, proteinG: 5, carbsG: 10, fatG: 2 })).toEqual([]);
    expect(closeTheGap({ kcal: 300, proteinG: 0, carbsG: 60, fatG: 5 })[0]!.nutrition.carbsG).toBeGreaterThan(10);
  });
});

describe("measuredTdee", () => {
  const today = "2026-12-29";
  const meals = Array.from({ length: 27 }, (_, i) => {
    const d = addDays(today, -(i + 1));
    return mealEntryInput.parse(meal({ localDate: d, items: [{ name: "x", quantity: 1, unit: "g", grams: 1, kcal: 2000, proteinG: 0, carbsG: 0, fatG: 0 }] }));
  });
  // Losing 0.5 kg a week while eating 2,000 kcal: about 550 kcal/day from stores, so TDEE ≈ 2,550.
  const weights = Array.from({ length: 28 }, (_, i) => weightLogInput.parse(weight(addDays(today, -27 + i), 90 - (i * 0.5) / 7)));

  it("measures energy use from intake and the weight slope", () => {
    const m = measuredTdee(meals, weights, today)!;
    expect(m.avgIntakeKcal).toBe(2000);
    expect(m.kgPerWeek).toBeCloseTo(-0.5, 1);
    expect(Math.abs(m.kcal - 2550)).toBeLessThanOrEqual(10);
    expect(m.confidence).toBe("high");
  });

  it("ignores partly logged days and today, and needs enough data", () => {
    const partial = [...meals, mealEntryInput.parse(meal({ localDate: addDays(today, -3), items: [{ name: "x", quantity: 1, unit: "g", grams: 1, kcal: 300, proteinG: 0, carbsG: 0, fatG: 0 }] }))];
    expect(measuredTdee(partial, weights, today)!.avgIntakeKcal).toBeGreaterThan(2000);
    expect(measuredTdee(meals.slice(0, 12), weights, today)!.confidence).toBe("medium");
    expect(measuredTdee(meals.slice(0, 5), weights, today)).toBeNull();
    expect(measuredTdee(meals, weights.slice(-5), today)).toBeNull();
    expect(measuredTdee(meals, [], today)).toBeNull();
  });
});

describe("coachBrief", () => {
  const week = [
    { key: "U1", name: "Upper 1", done: true, isPast: true },
    { key: "L1", name: "Lower 1", done: false, isPast: true },
    { key: null, name: null, done: false, isPast: false },
    { key: "U2", name: "Upper 2", done: false, isPast: false },
  ];
  const inputs = (over: Partial<BriefInputs> = {}): BriefInputs => ({
    target: dayTarget(base, plan, "2026-12-16"),
    hasPlan: true,
    intake: { kcal: 600, proteinG: 30 },
    hour: 14,
    sessionDone: false,
    week,
    pace: "on_pace",
    goalKgPerWeek: -0.5,
    tdee: null,
    ...over,
  });

  it("leads with the split day, then warnings and nudges", () => {
    const b = coachBrief(inputs());
    expect(b[0]).toMatchObject({ id: "day", title: "Rest day" });
    expect(b.map((x) => x.id)).toEqual(["day", "protein", "missed"]);
    expect(b[1]!.body).toMatch(/30 g of 160 g/);
    expect(b[2]!.title).toBe("Missed Lower 1");
  });

  it("covers training days, wins and pace problems", () => {
    const training = coachBrief(inputs({ target: dayTarget(base, plan, MON), intake: { kcal: 2400, proteinG: 170 }, sessionDone: true, week: [], pace: "too_fast" }));
    expect(training.map((x) => x.id)).toEqual(["day", "kcal", "pace", "protein"]);
    expect(training[0]!.title).toBe("Training day · Upper 1");
    const late = coachBrief(inputs({ target: dayTarget(base, plan, MON), hour: 18, intake: { kcal: 500, proteinG: 100 }, week: [], pace: "wrong_way" }));
    expect(late.map((x) => x.id)).toEqual(["day", "pace", "kcal", "session"]);
    expect(coachBrief(inputs({ week: [], pace: "too_slow", intake: { kcal: 900, proteinG: 80 } })).map((x) => x.id)).toEqual(["day", "pace", "protein"]);
    expect(coachBrief(inputs({ target: dayTarget(base, plan, MON), sessionDone: true, week: [], intake: { kcal: 900, proteinG: 80 } })).find((x) => x.id === "session")!.tone).toBe("good");
  });

  it("suggests a split or better targets, and stays quiet early in the day", () => {
    const none = coachBrief(inputs({ target: dayTarget(base, null, MON), hasPlan: false, hour: 7.5, week: [], tdee: { measured: 2500, formula: 2200 } }));
    expect(none.map((x) => x.id)).toEqual(["day", "tdee"]);
    expect(coachBrief(inputs({ target: null, hasPlan: true, week: [] }))).toEqual([]);
    expect(coachBrief(inputs({ week: [...week, { key: null, name: null, done: true, isPast: true }] })).some((x) => x.id === "missed")).toBe(false);
    expect(coachBrief(inputs({ week: [], tdee: { measured: 2250, formula: 2200 } })).some((x) => x.id === "tdee")).toBe(false);
  });
});

import { daySummary } from "../summary";
import { nutritionTargetInput } from "../profile";
import { target as targetFixture } from "../../test/fixtures";

describe("daySummary with a plan", () => {
  it("uses the split-aware target for the day", () => {
    const targets = [nutritionTargetInput.parse(targetFixture({ kcal: 2000, proteinG: 160, carbsG: 200, fatG: 62 }))];
    const empty = { meals: [], workouts: [], weights: [], habits: [], habitLogs: [], targets };
    expect(daySummary({ ...empty, localDate: MON, plan }).nutrition.target).toEqual({ kcal: 2200, proteinG: 160, carbsG: 250, fatG: 62 });
    expect(daySummary({ ...empty, localDate: MON }).nutrition.target?.kcal).toBe(2000);
  });
});
