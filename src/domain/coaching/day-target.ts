import { round } from "../base";
import type { NutritionTarget } from "../profile";
import { planDayOn, type TrainingPlan } from "../training/plan";

export type DayKind = "training" | "rest" | "flat";

export type DayTarget = Pick<NutritionTarget, "kcal" | "proteinG" | "carbsG" | "fatG"> & {
  kind: DayKind;
  /** Plan day trained today, e.g. "Upper 1". */
  dayName: string | null;
  /** Carbs moved onto (positive) or off (negative) this day, grams. */
  carbShiftG: number;
};

/** Share of the daily calorie target moved onto each training day, taken back evenly on rest days. */
const TRAINING_DAY_SHIFT = 0.1;
/** Rest days keep at least this share of the base carbs. */
const MIN_REST_CARB_SHARE = 0.5;

/**
 * Split-aware daily target. The week's calories stay exactly the same as 7 × the base target; training
 * days get extra carbs to fuel the session and rest days give the same amount back. Protein and fat
 * never move: protein drives muscle retention every day, fat is already at its floor or a share.
 * Without a plan, or a week of only training or only rest days, the base target is returned unchanged.
 */
export function dayTarget(base: Pick<NutritionTarget, "kcal" | "proteinG" | "carbsG" | "fatG">, plan: Pick<TrainingPlan, "schedule" | "days"> | null, localDate: string): DayTarget {
  const flat: DayTarget = { ...pick(base), kind: "flat", dayName: null, carbShiftG: 0 };
  if (!plan) return flat;
  const training = plan.schedule.filter(Boolean).length;
  const rest = 7 - training;
  if (training === 0 || rest === 0) return flat;
  // Grams moved per training day, limited so rest days never fall below half their carbs.
  const wanted = (base.kcal * TRAINING_DAY_SHIFT) / 4;
  const maxFromRest = (base.carbsG * (1 - MIN_REST_CARB_SHARE) * rest) / training;
  const perTraining = Math.min(wanted, maxFromRest);
  const day = planDayOn(plan, localDate);
  const shift = day ? perTraining : -(perTraining * training) / rest;
  const carbShiftG = round(shift, 0);
  return { ...pick(base), carbsG: base.carbsG + carbShiftG, kcal: base.kcal + carbShiftG * 4, kind: day ? "training" : "rest", dayName: day?.name ?? null, carbShiftG };
}

const pick = (t: Pick<NutritionTarget, "kcal" | "proteinG" | "carbsG" | "fatG">) => ({ kcal: t.kcal, proteinG: t.proteinG, carbsG: t.carbsG, fatG: t.fatG });
