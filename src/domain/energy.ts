import { macroKcal, type NutritionTarget, type UserProfile } from "./profile";
import { ageOn } from "./time";

const ACTIVITY_FACTORS: Record<UserProfile["activityLevel"], number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const KCAL_PER_KG = 7700;
const MIN_TARGET_KCAL = 1200;
const MAX_TARGET_KCAL = 6000;
const PROTEIN_G_PER_KG = 1.8;
const FAT_SHARE = 0.25;

/** Mifflin-St Jeor resting energy, kcal/day. */
export function bmr(p: Pick<UserProfile, "sexForEnergyCalc" | "heightCm">, weightKg: number, age: number): number {
  return 10 * weightKg + 6.25 * p.heightCm - 5 * age + (p.sexForEnergyCalc === "male" ? 5 : -161);
}

function rawEstimate(p: UserProfile, weightKg: number, today: string) {
  const age = ageOn(p.birthDate, today);
  const resting = bmr(p, weightKg, age);
  return { age, resting, total: resting * ACTIVITY_FACTORS[p.activityLevel] };
}

/** Resting (BMR) and total daily (TDEE) energy, rounded to whole kcal for display. */
export function energyEstimate(p: UserProfile, weightKg: number, today: string) {
  const e = rawEstimate(p, weightKg, today);
  return { age: e.age, bmrKcal: Math.round(e.resting), tdeeKcal: Math.round(e.total) };
}

/** Suggested targets: TDEE adjusted for the goal rate, protein by body weight, 25% fat, rest carbs. */
export function suggestTargets(p: UserProfile, weightKg: number, today: string): Omit<NutritionTarget, "id"> {
  const raw = rawEstimate(p, weightKg, today).total + (p.goalRateKgPerWeek * KCAL_PER_KG) / 7;
  const kcal = Math.round(Math.min(MAX_TARGET_KCAL, Math.max(MIN_TARGET_KCAL, raw)));
  const proteinG = Math.round(PROTEIN_G_PER_KG * weightKg);
  const fatG = Math.round((kcal * FAT_SHARE) / 9);
  const carbsG = Math.max(0, Math.round((kcal - macroKcal(proteinG, 0, fatG)) / 4));
  return { effectiveFrom: today, kcal, proteinG, carbsG, fatG, mode: "computed" };
}

