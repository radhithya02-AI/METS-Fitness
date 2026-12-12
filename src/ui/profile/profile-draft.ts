import { round } from "@/domain/base";
import { newId } from "@/domain/ids";
import { macroKcal, type NutritionTarget, type UserProfile } from "@/domain/profile";
import { cmToIn, inToCm, kgToLb, lbToKg } from "@/domain/units";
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
  const imperial = p.unitSystem === "imperial";
  const rate = Math.abs(p.goalRateKgPerWeek);
  return {
    ...p,
    height: str(imperial ? round(cmToIn(p.heightCm), 1) : p.heightCm),
    rate: str(imperial ? round(kgToLb(rate), 2) : rate),
  };
}

/** Converts display units back to the stored metric values and signs the rate from the goal. */
export function draftToProfile(d: ProfileDraft): unknown {
  const imperial = d.unitSystem === "imperial";
  const height = num(d.height);
  const rate = d.goal === "maintain" ? 0 : num(d.rate);
  const rateKg = rate === undefined ? undefined : imperial ? lbToKg(rate) : rate;
  return {
    id: d.id,
    displayName: d.displayName,
    birthDate: d.birthDate,
    sexForEnergyCalc: d.sexForEnergyCalc || undefined,
    heightCm: height === undefined ? undefined : imperial ? inToCm(height) : height,
    timezone: d.timezone,
    unitSystem: d.unitSystem,
    activityLevel: d.activityLevel,
    goal: d.goal,
    goalRateKgPerWeek: rateKg === undefined ? undefined : d.goal === "lose" ? -rateKg : rateKg,
  };
}

export type TargetDraft = { kcal: string; proteinG: string; carbsG: string; fatG: string };

export const EMPTY_TARGET: TargetDraft = { kcal: "", proteinG: "", carbsG: "", fatG: "" };

/** Calories implied by the macro fields (4/4/9), or null until all three are numbers. */
export function draftMacroKcal(d: TargetDraft): number | null {
  const [p, c, f] = [num(d.proteinG), num(d.carbsG), num(d.fatG)];
  return p === undefined || c === undefined || f === undefined ? null : Math.round(macroKcal(p, c, f));
}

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
