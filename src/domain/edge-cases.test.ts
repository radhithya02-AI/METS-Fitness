import { describe, expect, it } from "vitest";
import { meal, profile, weight } from "../test/fixtures";
import { measuredTdee } from "./coaching/adaptive";
import { dayTarget } from "./coaching/day-target";
import { closeTheGap } from "./coaching/gap";
import { nextTarget } from "./coaching/overload";
import { energyEstimate, targetPlan } from "./energy";
import { newId } from "./ids";
import { mealEntryInput } from "./meal";
import { parseMeal } from "./nutrition/parse";
import { macroKcal, userProfileInput } from "./profile";
import { addDays } from "./time";
import { buildPlan } from "./training/plan";
import { splitById } from "./training/splits";
import { weightLogInput } from "./weight";

const TODAY = "2026-12-15";
const person = (over: Record<string, unknown> = {}) =>
  userProfileInput.parse(profile({ sexForEnergyCalc: "female", heightCm: 160, birthDate: "1990-01-01", activityLevel: "sedentary", goal: "lose", goalRateKgPerWeek: -1, ...over }));

describe("energy and macro scaling at the extremes", () => {
  it("keeps macros consistent with calories from 45 kg to 180 kg", () => {
    for (const kg of [45, 60, 85, 120, 180]) {
      const t = targetPlan(person(), kg, TODAY);
      expect(t.kcal).toBeGreaterThanOrEqual(1200);
      expect(t.carbsG).toBeGreaterThanOrEqual(0);
      expect(Math.abs(macroKcal(t.proteinG, t.carbsG, t.fatG) - t.kcal), `${kg} kg`).toBeLessThanOrEqual(6);
      expect((t.fatG * 9) / t.kcal).toBeGreaterThanOrEqual(0.19);
    }
  });

  it("scales protein by a BMI-27 reference weight, not total weight, for heavy bodies", () => {
    const t = targetPlan(person(), 180, TODAY);
    expect(t.referenceKg).toBeLessThan(80);
    expect(t.proteinG).toBe(Math.round(2.0 * t.referenceKg));
    expect(t.notes.map((n) => n.code)).toContain("reference_weight");
  });

  it("holds the floor instead of an unsafe deficit for a small, sedentary person", () => {
    const t = targetPlan(person(), 45, TODAY);
    expect(t.kcal).toBe(1200);
    expect(t.notes.map((n) => n.code)).toContain("floor_applied");
  });

  it("uses a measured TDEE when one is given", () => {
    const p = person({ goal: "maintain", goalRateKgPerWeek: 0 });
    expect(targetPlan(p, 70, TODAY, 2400).kcal).toBe(2400);
    expect(targetPlan(p, 70, TODAY).kcal).toBe(energyEstimate(p, 70, TODAY).tdeeKcal);
  });
});

describe("split carb cycling edge cases", () => {
  const base = { kcal: 2000, proteinG: 150, carbsG: 220, fatG: 60 };
  const prefs = { daysPerWeek: 3, experience: "beginner", equipment: "dumbbells", focus: "general", sessionMinutes: 45 } as const;
  const plan = buildPlan({ id: newId(), split: splitById("full_body")!, prefs, mode: "coach", today: TODAY });

  it("keeps the weekly calories within rounding for a 3-day split", () => {
    const monday = addDays(TODAY, -1);
    const week = Array.from({ length: 7 }, (_, i) => dayTarget(base, plan, addDays(monday, i)));
    expect(week.filter((d) => d.kind === "training")).toHaveLength(3);
    expect(Math.abs(week.reduce((s, d) => s + d.kcal, 0) - 7 * base.kcal)).toBeLessThanOrEqual(14);
    for (const d of week) {
      expect(d.proteinG).toBe(base.proteinG);
      expect(d.fatG).toBe(base.fatG);
    }
  });

  it("is flat when the plan has no training days at all", () => {
    expect(dayTarget(base, { ...plan, schedule: [null, null, null, null, null, null, null] }, TODAY).kind).toBe("flat");
  });
});

describe("offline ingredient parser edge cases", () => {
  it("reads kilograms, litres and glasses", () => {
    expect(parseMeal("1 kg rice").lines[0]!.grams).toBe(1000);
    expect(parseMeal("0.5 l milk").lines[0]).toMatchObject({ unit: "ml", quantity: 500 });
    const glass = parseMeal("1 glass milk").lines[0]!;
    expect(glass.quantity).toBe(250);
    expect(glass.assumption).toMatch(/250 ml/);
  });

  it("keeps unknown words as unmatched and never invents nutrients", () => {
    const m = parseMeal("2 zorblax, 100 g paneer");
    expect(m.unmatched).toEqual(["2 zorblax"]);
    expect(m.lines).toHaveLength(1);
    expect(m.totals.kcal).toBe(m.lines[0]!.kcal);
  });

  it("handles empty and whitespace-only text", () => {
    expect(parseMeal("   ")).toMatchObject({ lines: [], unmatched: [] });
    expect(parseMeal("").totals.kcal).toBe(0);
  });

  it("totals the soya bhurji recipe from its ingredients", () => {
    const m = parseMeal("Soya bhurji: 80g soya chunks, 1 onion, 1 tomato, 1 tsp oil");
    expect(m.title).toMatch(/soya bhurji/i);
    expect(m.unmatched).toEqual([]);
    expect(m.lines).toHaveLength(4);
    expect(m.totals.proteinG).toBeGreaterThan(38);
    expect(m.totals.kcal).toBeCloseTo(m.lines.reduce((s, l) => s + l.kcal, 0), 0);
  });
});

describe("overload autopilot edge cases", () => {
  const range = { repsMin: 8, repsMax: 12 };
  it("only looks at the latest session for the next step", () => {
    const hist = [
      { localDate: "2026-12-01", sets: [{ reps: 12, weightKg: 40 }] },
      { localDate: "2026-12-08", sets: [{ reps: 9, weightKg: 42.5 }] },
    ];
    expect(nextTarget("Barbell bench press", hist, range)).toMatchObject({ weightKg: 42.5, reps: 10, action: "add_reps" });
  });

  it("never suggests a negative or zero load after a deload of a light weight", () => {
    const hist = [
      { localDate: "2026-12-01", sets: [{ reps: 4, weightKg: 2 }] },
      { localDate: "2026-12-08", sets: [{ reps: 5, weightKg: 2 }] },
    ];
    const t = nextTarget("Dumbbell lateral raise", hist, range)!;
    expect(t.action).toBe("deload");
    expect(t.weightKg).toBeGreaterThan(0);
  });
});

describe("close-the-gap diet ranking", () => {
  const gap = { kcal: 550, proteinG: 40, carbsG: 50, fatG: 18 };
  it("ranks ideas by fit, best first, for every diet", () => {
    for (const diet of ["veg", "eggetarian", "any"] as const) {
      const ideas = closeTheGap(gap, diet, 5);
      expect(ideas.length, diet).toBeGreaterThan(0);
      for (let i = 1; i < ideas.length; i++) expect(ideas[i - 1]!.fit).toBeGreaterThanOrEqual(ideas[i]!.fit);
    }
  });

  it("keeps veg free of eggs and meat, and eggetarian free of meat", () => {
    expect(closeTheGap(gap, "veg", 8).map((i) => i.text).join(" ")).not.toMatch(/egg|chicken|fish|tuna|mutton/i);
    expect(closeTheGap(gap, "eggetarian", 8).map((i) => i.text).join(" ")).not.toMatch(/chicken|fish|tuna|mutton/i);
  });

  it("does not suggest more food when only fat or carbs remain in tiny amounts", () => {
    expect(closeTheGap({ kcal: 50, proteinG: 0, carbsG: 5, fatG: 3 }, "any")).toEqual([]);
  });
});

describe("28-day measured energy use window", () => {
  const today = "2026-12-29";
  const intake = (d: string, kcal: number) => mealEntryInput.parse(meal({ localDate: d, items: [{ name: "x", quantity: 1, unit: "g", grams: 1, kcal, proteinG: 0, carbsG: 0, fatG: 0 }] }));
  const flatWeights = Array.from({ length: 28 }, (_, i) => weightLogInput.parse(weight(addDays(today, -27 + i), 80)));

  it("equals intake when weight is stable", () => {
    const meals = Array.from({ length: 20 }, (_, i) => intake(addDays(today, -(i + 1)), 2300));
    const m = measuredTdee(meals, flatWeights, today)!;
    expect(m.kgPerWeek).toBeCloseTo(0, 2);
    expect(Math.abs(m.kcal - 2300)).toBeLessThanOrEqual(5);
  });

  it("ignores meals older than 28 days", () => {
    const recent = Array.from({ length: 15 }, (_, i) => intake(addDays(today, -(i + 1)), 2000));
    const old = Array.from({ length: 15 }, (_, i) => intake(addDays(today, -(30 + i)), 4000));
    expect(measuredTdee([...recent, ...old], flatWeights, today)!.avgIntakeKcal).toBe(2000);
  });

  it("adds up several meals on the same day", () => {
    const meals = Array.from({ length: 12 }, (_, i) => [intake(addDays(today, -(i + 1)), 1000), intake(addDays(today, -(i + 1)), 1200)]).flat();
    expect(measuredTdee(meals, flatWeights, today)!.avgIntakeKcal).toBe(2200);
  });
});

describe("cap notes", () => {
  it("keeps a request that is only a few kcal past the cap, without a note", () => {
    const p = userProfileInput.parse(profile({ sexForEnergyCalc: "male", heightCm: 175, birthDate: "2002-06-01", activityLevel: "sedentary", goal: "lose", goalRateKgPerWeek: -0.5 }));
    const t = targetPlan(p, 85, "2026-12-14");
    expect(t.requestedDeltaKcal).toBe(-550);
    expect(Math.abs(t.appliedDeltaKcal + 550)).toBeLessThanOrEqual(1);
    expect(t.notes.map((n) => n.code)).not.toContain("deficit_capped");
  });
});

describe("overload jumps stay on plate sizes", () => {
  const top = (kg: number) => [{ localDate: "2026-12-08", sets: [{ reps: 10, weightKg: kg }, { reps: 10, weightKg: kg }] }];
  const range = { repsMin: 6, repsMax: 10 };
  it("steps 5 → 2.5 → 1 kg as the load gets lighter", () => {
    expect(nextTarget("Romanian deadlift", top(40), range)!.weightKg).toBe(42.5);
    expect(nextTarget("Back squat", top(80), range)!.weightKg).toBe(85);
    expect(nextTarget("Leg press", top(20), range)!.weightKg).toBe(21);
    expect(nextTarget("Overhead press", top(20), range)!.weightKg).toBe(21);
    expect(nextTarget("Overhead press", top(30), range)!.weightKg).toBe(32.5);
  });
});

describe("second days vary the movements", () => {
  it("gives Upper 2 and Lower 2 different main lifts from Upper 1 and Lower 1", () => {
    const prefs = { daysPerWeek: 4, experience: "intermediate", equipment: "full_gym", focus: "muscle", sessionMinutes: 60 } as const;
    const plan = buildPlan({ id: newId(), split: splitById("upper_lower")!, prefs, mode: "coach", today: TODAY });
    const names = (key: string) => plan.days.find((d) => d.key === key)!.exercises.map((e) => e.name);
    expect(names("U1")[0]).toBe("Barbell bench press");
    expect(names("U2")[0]).toBe("Incline dumbbell press");
    expect(names("L1")[0]).toBe("Back squat");
    expect(names("L2")[0]).toBe("Deadlift");
    for (const day of plan.days) expect(new Set(day.exercises.map((e) => e.name)).size).toBe(day.exercises.length);
  });
});

describe("a plan started mid-week", () => {
  it("does not count days before the start as missed or planned", async () => {
    const { weekProgress } = await import("./training/progress");
    const { coachBrief } = await import("./coaching/brief");
    const prefs = { daysPerWeek: 4, experience: "intermediate", equipment: "full_gym", focus: "muscle", sessionMinutes: 60 } as const;
    const plan = buildPlan({ id: newId(), split: splitById("upper_lower")!, prefs, mode: "coach", today: "2026-12-16" }); // Wednesday
    const w = weekProgress(plan, [], "2026-12-17");
    expect(w.planned).toBe(2);
    expect(w.days.slice(0, 2).every((d) => d.beforePlan)).toBe(true);
    const brief = coachBrief({ week: w.days } as never);
    expect(brief.map((b) => b.id)).not.toContain("missed");
  });
});
