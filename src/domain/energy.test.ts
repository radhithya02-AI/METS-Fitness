import { describe, expect, it } from "vitest";
import { profile } from "../test/fixtures";
import { energyEstimate, referenceWeightKg, suggestTargets, targetPlan } from "./energy";
import { macroKcal, nutritionTargetInput, userProfileInput } from "./profile";

const TODAY = "2026-12-12";
const man = (over: Record<string, unknown> = {}) =>
  userProfileInput.parse(profile({ sexForEnergyCalc: "male", heightCm: 175, birthDate: "2002-06-01", activityLevel: "sedentary", goal: "lose", goalRateKgPerWeek: -1, ...over }));

describe("targetPlan: the 1,200 kcal collapse", () => {
  it("caps a 1 kg/week deficit at 25% of TDEE instead of falling to 1,200 kcal (85 kg, sedentary)", () => {
    const p = man();
    const e = energyEstimate(p, 85, TODAY);
    // Mifflin-St Jeor: 850 + 1093.75 - 120 + 5 = 1828.75; sedentary x1.2 = 2194.5. Matches the reported 1,831 / 2,198.
    expect(e).toEqual({ age: 24, bmrKcal: 1829, tdeeKcal: 2195 });
    const t = targetPlan(p, 85, TODAY);
    expect(t.kcal).toBe(Math.round(2194.5 * 0.75));
    expect(t.kcal).toBeGreaterThan(1600);
    expect(t.requestedDeltaKcal).toBe(-1100);
    expect(t.appliedDeltaKcal).toBe(t.kcal - 2195 + 1);
    expect(t.notes.map((n) => n.code)).toContain("deficit_capped");
    expect(t.expectedKgPerWeek).toBeCloseTo(-0.5, 1);
  });

  it("keeps an achievable deficit as asked", () => {
    const t = targetPlan(man({ goalRateKgPerWeek: -0.25 }), 85, TODAY);
    expect(t.requestedDeltaKcal).toBe(-275);
    expect(Math.abs(t.appliedDeltaKcal + 275)).toBeLessThanOrEqual(1);
    expect(t.notes.some((n) => n.code === "deficit_capped")).toBe(false);
  });
});

describe("targetPlan: goals", () => {
  it("maintenance eats at TDEE", () => {
    const p = man({ goal: "maintain", goalRateKgPerWeek: 0, activityLevel: "moderate" });
    expect(targetPlan(p, 80, TODAY).kcal).toBe(energyEstimate(p, 80, TODAY).tdeeKcal);
  });

  it("lean bulk adds the asked surplus and caps it at 15% of TDEE", () => {
    const small = targetPlan(man({ goal: "gain", goalRateKgPerWeek: 0.25, activityLevel: "moderate" }), 80, TODAY);
    expect(small.appliedDeltaKcal).toBe(275);
    const big = targetPlan(man({ goal: "gain", goalRateKgPerWeek: 0.5, activityLevel: "sedentary" }), 60, TODAY);
    expect(big.notes.map((n) => n.code)).toContain("surplus_capped");
    expect(big.appliedDeltaKcal).toBeLessThan(big.requestedDeltaKcal);
  });

  it("applies the sex-specific floor only for small, sedentary bodies", () => {
    const p = userProfileInput.parse(profile({ sexForEnergyCalc: "female", heightCm: 150, activityLevel: "sedentary", goal: "lose", goalRateKgPerWeek: -1 }));
    const t = targetPlan(p, 45, TODAY);
    expect(t.kcal).toBe(1200);
    expect(t.notes.map((n) => n.code)).toContain("floor_applied");
    expect(targetPlan(man({ heightCm: 150, birthDate: "1950-01-01" }), 45, TODAY).kcal).toBe(1500);
  });
});

describe("targetPlan: macros scale with body weight", () => {
  it("sets protein and fat by g/kg and fills carbs with the rest", () => {
    const t = targetPlan(man({ goal: "maintain", goalRateKgPerWeek: 0, activityLevel: "active" }), 70, TODAY);
    expect(t.proteinG).toBe(Math.round(1.8 * 70));
    // 0.8 g/kg (56 g) is under 20% of this active TDEE, so the 20% floor sets fat.
    expect(t.fatG).toBe(Math.round(Math.max(0.8 * 70, (0.2 * t.kcal) / 9)));
    expect(targetPlan(man({ goal: "maintain", goalRateKgPerWeek: 0 }), 70, TODAY).fatG).toBe(Math.round(0.8 * 70));
    expect(t.carbsG).toBe(Math.round((t.kcal - 4 * t.proteinG - 9 * t.fatG) / 4));
  });

  it("raises protein per kg in a deficit", () => {
    expect(targetPlan(man({ goalRateKgPerWeek: -0.5 }), 70, TODAY).proteinPerKg).toBe(2.0);
    expect(targetPlan(man({ goal: "gain", goalRateKgPerWeek: 0.25 }), 70, TODAY).proteinPerKg).toBe(1.8);
  });

  it("scales with weight: heavier means more protein, not a fixed split", () => {
    const light = targetPlan(man({ goal: "maintain", goalRateKgPerWeek: 0, heightCm: 185 }), 65, TODAY);
    const heavy = targetPlan(man({ goal: "maintain", goalRateKgPerWeek: 0, heightCm: 185 }), 90, TODAY);
    expect(heavy.proteinG).toBeGreaterThan(light.proteinG);
    expect(heavy.kcal).toBeGreaterThan(light.kcal);
    expect(light.proteinG / light.kcal).not.toBeCloseTo(heavy.proteinG / heavy.kcal, 3);
  });

  it("uses the weight at BMI 27 above it", () => {
    expect(referenceWeightKg(175, 70)).toBe(70);
    expect(referenceWeightKg(175, 120)).toBeCloseTo(82.6875);
    const t = targetPlan(man({ goalRateKgPerWeek: -0.5 }), 120, TODAY);
    expect(t.proteinG).toBe(Math.round(2.0 * 82.6875));
    expect(t.notes.map((n) => n.code)).toContain("reference_weight");
  });

  it("holds fat within 20-35% of calories", () => {
    for (const w of [45, 60, 85, 110, 150]) {
      const t = targetPlan(man({ goalRateKgPerWeek: -0.5 }), w, TODAY);
      const share = (9 * t.fatG) / t.kcal;
      expect(share).toBeGreaterThanOrEqual(0.195);
      expect(share).toBeLessThanOrEqual(0.355);
    }
  });

  it("always passes target validation (macros within 5% of calories)", () => {
    for (const goal of [["lose", -1], ["lose", -0.5], ["maintain", 0], ["gain", 0.25], ["gain", 0.5]] as const) {
      for (const sex of ["male", "female"] as const) {
        for (const w of [40, 55, 70, 85, 100, 140]) {
          const p = man({ goal: goal[0], goalRateKgPerWeek: goal[1], sexForEnergyCalc: sex });
          const t = suggestTargets(p, w, TODAY);
          expect(Math.abs(macroKcal(t.proteinG, t.carbsG, t.fatG) - t.kcal)).toBeLessThanOrEqual(t.kcal * 0.05);
          expect(nutritionTargetInput.safeParse({ ...t, id: profile().id }).success).toBe(true);
        }
      }
    }
  });
});
