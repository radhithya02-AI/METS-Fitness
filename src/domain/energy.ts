import { macroKcal, type NutritionTarget, type UserProfile } from "./profile";
import { ageOn } from "./time";

const ACTIVITY_FACTORS: Record<UserProfile["activityLevel"], number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

/** Energy in 1 kg of body mass change, the usual planning figure. */
const KCAL_PER_KG = 7700;
const MAX_TARGET_KCAL = 6000;
/**
 * Hard limits on how far the target moves from TDEE. A deficit past ~25% of TDEE costs lean mass and
 * adherence; a lean bulk past ~15% mostly adds fat. Without these caps a 1 kg/week loss goal took
 * 1,100 kcal/day off a 2,198 kcal TDEE and the result fell through to a flat 1,200 kcal floor.
 */
const MAX_DEFICIT_SHARE = 0.25;
const MAX_SURPLUS_SHARE = 0.15;
/** Common clinical minimums for unsupervised diets. Only reached by small, sedentary bodies. */
const MIN_KCAL: Record<UserProfile["sexForEnergyCalc"], number> = { female: 1200, male: 1500 };

/**
 * Protein and fat per kg of reference body weight, by goal. Protein: 1.6 g/kg is where gains plateau on
 * average (Morton 2018), deficits need more to keep lean mass (ISSN 2017: 1.6-2.4). Fat: 0.6-1 g/kg,
 * kept within 20-35% of calories.
 */
const PROTEIN_G_PER_KG: Record<UserProfile["goal"], number> = { lose: 2.0, maintain: 1.8, gain: 1.8 };
const FAT_G_PER_KG: Record<UserProfile["goal"], number> = { lose: 0.7, maintain: 0.8, gain: 0.9 };
const FAT_SHARE = { min: 0.2, max: 0.35 };
/** Above this BMI, grams per kg use the weight at this BMI, so a heavier body isn't told to eat 250 g of protein. */
const REFERENCE_BMI = 27;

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

/** Body weight used for g/kg rules: actual weight, or the weight at BMI 27 for heavier bodies. */
export function referenceWeightKg(heightCm: number, weightKg: number): number {
  const m = heightCm / 100;
  return Math.min(weightKg, REFERENCE_BMI * m * m);
}

const CAP_SLACK_KCAL = 25;

type TargetNote = { code: "deficit_capped" | "surplus_capped" | "floor_applied" | "reference_weight"; message: string };

export type TargetPlan = Omit<NutritionTarget, "id"> & {
  /** Daily change from TDEE that the goal rate asks for, and the change applied after the caps. */
  requestedDeltaKcal: number;
  appliedDeltaKcal: number;
  /** Weekly change the applied target gives, kg (negative = loss). */
  expectedKgPerWeek: number;
  proteinPerKg: number;
  fatPerKg: number;
  referenceKg: number;
  notes: TargetNote[];
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const kcalText = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * Suggested daily targets from the profile and today's weight:
 * 1. TDEE = Mifflin-St Jeor BMR × activity factor.
 * 2. Goal rate × 7,700 kcal/kg ÷ 7, capped at 25% of TDEE for a deficit and 15% for a surplus.
 * 3. Never below the sex-specific minimum (1,500 / 1,200 kcal).
 * 4. Protein and fat from g/kg of reference weight (fat held to 20-35% of calories); carbs fill the rest.
 */
export function targetPlan(p: UserProfile, weightKg: number, today: string, measuredTdee?: number): TargetPlan {
  // A measured TDEE (see coaching/adaptive.ts) replaces the formula when there is enough logged data.
  const tdee = measuredTdee ?? rawEstimate(p, weightKg, today).total;
  const notes: TargetNote[] = [];
  const requested = (p.goalRateKgPerWeek * KCAL_PER_KG) / 7;
  let delta = requested;
  // A request within a few kcal of a cap is kept as asked: capping 550 to 549 only adds noise.
  if (requested < -MAX_DEFICIT_SHARE * tdee - CAP_SLACK_KCAL) {
    delta = -MAX_DEFICIT_SHARE * tdee;
    notes.push({ code: "deficit_capped", message: `Your rate needs a ${kcalText(-requested)} kcal daily deficit. It's capped at 25% of TDEE (${kcalText(-delta)} kcal) to protect muscle and energy.` });
  } else if (requested > MAX_SURPLUS_SHARE * tdee + CAP_SLACK_KCAL) {
    delta = MAX_SURPLUS_SHARE * tdee;
    notes.push({ code: "surplus_capped", message: `Your rate needs a ${kcalText(requested)} kcal daily surplus. A lean bulk is capped at 15% of TDEE (${kcalText(delta)} kcal) to limit fat gain.` });
  }
  const floor = MIN_KCAL[p.sexForEnergyCalc];
  let kcal = Math.round(Math.min(MAX_TARGET_KCAL, tdee + delta));
  if (kcal < floor) {
    kcal = floor;
    notes.push({ code: "floor_applied", message: `Raised to ${kcalText(floor)} kcal, the lowest target that's safe without medical supervision.` });
  }

  const referenceKg = referenceWeightKg(p.heightCm, weightKg);
  if (referenceKg < weightKg) notes.push({ code: "reference_weight", message: `Protein and fat use ${round1(referenceKg)} kg (your weight at BMI ${REFERENCE_BMI}), not your full body weight.` });
  const proteinPerKg = PROTEIN_G_PER_KG[p.goal];
  const proteinG = Math.round(proteinPerKg * referenceKg);
  const fatByWeight = FAT_G_PER_KG[p.goal] * referenceKg;
  const fatG = Math.round(Math.min((FAT_SHARE.max * kcal) / 9, Math.max((FAT_SHARE.min * kcal) / 9, fatByWeight)));
  let carbsG = Math.round((kcal - macroKcal(proteinG, 0, fatG)) / 4);
  // Only at the floor with a very high reference weight: keep the macros honest and let calories follow.
  if (carbsG < 0) {
    carbsG = 0;
    kcal = Math.round(macroKcal(proteinG, 0, fatG));
  }
  const appliedDeltaKcal = Math.round(kcal - tdee);
  return {
    effectiveFrom: today,
    kcal,
    proteinG,
    carbsG,
    fatG,
    mode: "computed",
    requestedDeltaKcal: Math.round(requested),
    appliedDeltaKcal,
    expectedKgPerWeek: Math.round(((appliedDeltaKcal * 7) / KCAL_PER_KG) * 100) / 100,
    proteinPerKg,
    fatPerKg: round1(fatG / referenceKg),
    referenceKg: round1(referenceKg),
    notes,
  };
}

/** The suggestion as a storable target (no explanation fields). */
export function suggestTargets(p: UserProfile, weightKg: number, today: string, measuredTdee?: number): Omit<NutritionTarget, "id"> {
  const { effectiveFrom, kcal, proteinG, carbsG, fatG, mode } = targetPlan(p, weightKg, today, measuredTdee);
  return { effectiveFrom, kcal, proteinG, carbsG, fatG, mode };
}
