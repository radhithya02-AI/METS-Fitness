import { newId } from "@/domain/ids";
import type { NutritionTarget, UserProfile } from "@/domain/profile";
import { displayLength, lengthToCm, weightForInput, weightToKg } from "@/domain/units";
import { num, str } from "../forms";

export type ProfileDraft = {
  id: string;
  displayName: string;
  birthDate: string;
  sexForEnergyCalc: UserProfile["sexForEnergyCalc"] | "";
  /** In cm or inches, following unitSystem. */
  height: string;
  timezone: string;
  unitSystem: UserProfile["unitSystem"];
  activityLevel: UserProfile["activityLevel"];
  goal: UserProfile["goal"];
  /** Weekly change as a positive number in kg or lb; the goal gives the sign. */
  rate: string;
};

export const ACTIVITY_LABELS: Record<UserProfile["activityLevel"], string> = {
  sedentary: "Sedentary (desk job, little exercise)",
  light: "Light (exercise 1–3 days a week)",
  moderate: "Moderate (3–5 days a week)",
  active: "Active (6–7 days a week)",
  very_active: "Very active (hard daily training or physical job)",
};

export const newProfileDraft = (timezone: string, name = ""): ProfileDraft => ({
  id: newId(),
  displayName: name,
  birthDate: "",
  sexForEnergyCalc: "",
  height: "",
  timezone,
  unitSystem: "metric",
  activityLevel: "moderate",
  goal: "maintain",
  rate: "0",
});

export function profileToDraft(p: UserProfile): ProfileDraft {
  const rate = Math.abs(p.goalRateKgPerWeek);
  return {
    ...p,
    height: str(displayLength(p.heightCm, p.unitSystem)),
    rate: str(weightForInput(rate, p.unitSystem, 2)),
  };
}

/** Converts display units back to the stored metric values and signs the rate from the goal. */
export function draftToProfile(d: ProfileDraft): unknown {
  const imperial = d.unitSystem === "imperial";
  const height = num(d.height);
  const typed = num(d.rate);
  // People often type "-0.5" for a loss; the goal already gives the sign, so only the size counts.
  const rate = d.goal === "maintain" ? 0 : typed === undefined ? undefined : Math.abs(typed);
  const rateKg = rate === undefined ? undefined : weightToKg(rate, d.unitSystem);
  return {
    id: d.id,
    displayName: d.displayName,
    birthDate: d.birthDate,
    sexForEnergyCalc: d.sexForEnergyCalc || undefined,
    heightCm: height === undefined ? undefined : lengthToCm(height, d.unitSystem),
    timezone: d.timezone,
    unitSystem: d.unitSystem,
    activityLevel: d.activityLevel,
    goal: d.goal,
    goalRateKgPerWeek: rateKg === undefined ? undefined : d.goal === "lose" ? -rateKg : rateKg,
  };
}

/** Converts the height and rate fields when the unit system changes, so the values keep their meaning. */
export function switchUnits(d: ProfileDraft, unitSystem: ProfileDraft["unitSystem"]): ProfileDraft {
  if (unitSystem === d.unitSystem) return d;
  const height = num(d.height);
  const rate = num(d.rate);
  return {
    ...d,
    unitSystem,
    height: height === undefined ? d.height : str(displayLength(lengthToCm(height, d.unitSystem), unitSystem)),
    rate: rate === undefined ? d.rate : str(weightForInput(weightToKg(rate, d.unitSystem), unitSystem, 2)),
  };
}

export type TargetDraft = { kcal: string; proteinG: string; carbsG: string; fatG: string };

export const EMPTY_TARGET: TargetDraft = { kcal: "", proteinG: "", carbsG: "", fatG: "" };

export const targetToDraft = (t: Pick<NutritionTarget, "kcal" | "proteinG" | "carbsG" | "fatG">): TargetDraft => ({
  kcal: str(t.kcal),
  proteinG: str(t.proteinG),
  carbsG: str(t.carbsG),
  fatG: str(t.fatG),
});

/**
 * A target that takes effect today. Saving twice on one day edits that day's target, so history
 * keeps one target per day and past days keep the target that applied then.
 */
export function draftToTarget(d: TargetDraft, mode: NutritionTarget["mode"], today: string, sameDay?: { id: string }): unknown {
  return {
    id: sameDay?.id ?? newId(),
    effectiveFrom: today,
    kcal: num(d.kcal),
    proteinG: num(d.proteinG),
    carbsG: num(d.carbsG),
    fatG: num(d.fatG),
    mode,
  };
}
