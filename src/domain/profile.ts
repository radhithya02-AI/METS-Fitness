import { z } from "zod";
import { fixed, idSchema, text } from "./base";
import { ok, fail, type Result, type Warning } from "./result";
import { ageOn, localDateSchema, timezoneSchema } from "./time";

const ACTIVITY_LEVELS = ["sedentary", "light", "moderate", "active", "very_active"] as const;
const GOALS = ["lose", "maintain", "gain"] as const;

export const userProfileInput = z
  .object({
    id: idSchema,
    displayName: text(1, 60),
    birthDate: localDateSchema,
    /** Used only for the BMR formula. */
    sexForEnergyCalc: z.enum(["female", "male"]),
    heightCm: fixed(100, 250, 1),
    timezone: timezoneSchema,
    unitSystem: z.enum(["metric", "imperial"]),
    activityLevel: z.enum(ACTIVITY_LEVELS),
    goal: z.enum(GOALS),
    goalRateKgPerWeek: fixed(-1, 0.5, 2),
  })
  .superRefine((p, ctx) => {
    const r = p.goalRateKgPerWeek;
    if ((p.goal === "lose" && r >= 0) || (p.goal === "gain" && r <= 0) || (p.goal === "maintain" && r !== 0)) {
      ctx.addIssue({ code: "custom", path: ["goalRateKgPerWeek"], message: "Rate must match the goal (negative to lose, positive to gain, 0 to maintain)." });
    }
  });
export type UserProfile = z.output<typeof userProfileInput>;

const MIN_AGE = 13;
const MAX_AGE = 100;

export function checkAge(birthDate: string, today: string): Result<number> {
  const age = ageOn(birthDate, today);
  return age >= MIN_AGE && age <= MAX_AGE
    ? ok(age)
    : fail("validation", `Age must be between ${MIN_AGE} and ${MAX_AGE}.`, { birthDate: ["Check the birth date."] });
}

/** Calories from macros using Atwater factors (4/4/9). */
export const macroKcal = (proteinG: number, carbsG: number, fatG: number): number => 4 * proteinG + 4 * carbsG + 9 * fatG;

const TARGET_MACRO_TOLERANCE = 0.05;
const LOW_KCAL_WARNING = 1200;

const grams = fixed(0, 1000, 0);

export const nutritionTargetInput = z
  .object({
    id: idSchema,
    /** Targets are versioned: a day uses the latest target whose effectiveFrom is on or before it. */
    effectiveFrom: localDateSchema,
    kcal: z.number().int().min(1000).max(6000),
    proteinG: grams,
    carbsG: grams,
    fatG: grams,
    fiberG: grams.optional(),
    mode: z.enum(["computed", "manual"]),
  })
  .superRefine((t, ctx) => {
    const fromMacros = macroKcal(t.proteinG, t.carbsG, t.fatG);
    if (Math.abs(fromMacros - t.kcal) > t.kcal * TARGET_MACRO_TOLERANCE) {
      ctx.addIssue({ code: "custom", path: ["kcal"], message: `Macros add up to ${Math.round(fromMacros)} kcal, more than 5% away from ${t.kcal}.` });
    }
  });
export type NutritionTarget = z.output<typeof nutritionTargetInput>;

export function targetWarnings(t: NutritionTarget): Warning[] {
  return t.kcal < LOW_KCAL_WARNING
    ? [{ code: "low_calorie_target", message: `Targets under ${LOW_KCAL_WARNING} kcal are hard to meet nutrient needs on.`, path: "kcal" }]
    : [];
}

/** The target in force on a day, or null when none applies yet. */
export function targetFor(localDate: string, targets: readonly NutritionTarget[]): NutritionTarget | null {
  let best: NutritionTarget | null = null;
  for (const t of targets) if (t.effectiveFrom <= localDate && (!best || t.effectiveFrom > best.effectiveFrom)) best = t;
  return best;
}
