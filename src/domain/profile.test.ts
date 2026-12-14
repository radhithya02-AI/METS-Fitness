import { describe, expect, it } from "vitest";
import { profile, target } from "../test/fixtures";
import { suggestTargets, bmr } from "./energy";
import { checkAge, nutritionTargetInput, targetFor, targetWarnings, userProfileInput } from "./profile";

describe("userProfileInput", () => {
  it("accepts a valid profile and rounds height", () => {
    const p = userProfileInput.parse(profile({ heightCm: 178.26 }));
    expect(p.heightCm).toBe(178.3);
  });
  it.each([
    [{ goal: "lose", goalRateKgPerWeek: 0.25 }],
    [{ goal: "gain", goalRateKgPerWeek: -0.25 }],
    [{ goal: "maintain", goalRateKgPerWeek: 0.25 }],
    [{ heightCm: 90 }],
    [{ timezone: "Nowhere/Land" }],
    [{ displayName: "   " }],
  ])("rejects %o", (over) => expect(userProfileInput.safeParse(profile(over)).success).toBe(false));
  it("rejects a non-v7 id", () => expect(userProfileInput.safeParse(profile({ id: "6f1c9b8e-2d4a-4c3b-9a1e-5f6d7c8b9a0e" })).success).toBe(false));
  it("checks age range", () => {
    expect(checkAge("2010-01-01", "2026-12-12").ok).toBe(true);
    expect(checkAge("2015-01-01", "2026-12-12").ok).toBe(false);
    expect(checkAge("1900-01-01", "2026-12-12").ok).toBe(false);
  });
});

describe("nutritionTargetInput", () => {
  it("accepts macros within 5% of kcal", () => expect(nutritionTargetInput.safeParse(target()).success).toBe(true));
  it("rejects macros that don't add up", () => {
    const r = nutritionTargetInput.safeParse(target({ kcal: 3000 }));
    expect(r.success).toBe(false);
  });
  it("warns on low calorie targets", () => {
    const t = nutritionTargetInput.parse(target({ kcal: 1100, proteinG: 90, carbsG: 105, fatG: 37 }));
    expect(targetWarnings(t).map((w) => w.code)).toEqual(["low_calorie_target"]);
    expect(targetWarnings(nutritionTargetInput.parse(target()))).toEqual([]);
  });
  it("picks the latest target on or before a day", () => {
    const a = nutritionTargetInput.parse(target({ effectiveFrom: "2026-01-01" }));
    const b = nutritionTargetInput.parse(target({ effectiveFrom: "2026-06-01", kcal: 2000, proteinG: 150, carbsG: 190, fatG: 71 }));
    expect(targetFor("2025-12-31", [a, b])).toBeNull();
    expect(targetFor("2026-03-01", [b, a])?.kcal).toBe(2200);
    expect(targetFor("2026-06-01", [a, b])?.kcal).toBe(2000);
  });
});

describe("energy", () => {
  it("matches Mifflin-St Jeor reference values", () => {
    expect(bmr({ sexForEnergyCalc: "male", heightCm: 180 }, 80, 30)).toBe(1780);
    expect(bmr({ sexForEnergyCalc: "female", heightCm: 165 }, 60, 30)).toBeCloseTo(1320.25);
  });
  it("suggests targets that pass target validation", () => {
    const p = userProfileInput.parse(profile());
    const t = suggestTargets(p, 82, "2026-12-12");
    expect(t.kcal).toBeGreaterThan(1200);
    // Losing: 2.0 g/kg.
    expect(t.proteinG).toBe(164);
    expect(nutritionTargetInput.safeParse({ ...t, id: profile().id }).success).toBe(true);
  });
  it("never suggests below 1200 kcal", () => {
    const p = userProfileInput.parse(profile({ sexForEnergyCalc: "female", heightCm: 150, activityLevel: "sedentary", goalRateKgPerWeek: -1 }));
    expect(suggestTargets(p, 45, "2026-12-12").kcal).toBe(1200);
  });
});
