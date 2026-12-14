import type { UserProfile } from "../profile";
import { SPLITS, type Split, type TrainingPrefs } from "./splits";

export type RankedSplit = {
  split: Split;
  /** 0-100. */
  score: number;
  /** Plain reasons, strongest first. */
  reasons: string[];
  cautions: string[];
};

const WEIGHTS = { days: 35, experience: 20, focus: 20, equipment: 10, frequency: 10, time: 5 } as const;

const EXPERIENCE_LABEL = { beginner: "beginners", intermediate: "intermediate lifters", advanced: "advanced lifters" } as const;
const FOCUS_LABEL = { muscle: "building muscle", strength: "getting stronger", fat_loss: "losing fat while keeping muscle", general: "general fitness" } as const;
const EQUIPMENT_LABEL = { full_gym: "a full gym", dumbbells: "dumbbells at home", bodyweight: "bodyweight only" } as const;

/** How well the split's day count fits the days available: exact is best, fewer is fine, more doesn't fit. */
function daysFit(split: Split, available: number): number {
  if (split.days === available) return 1;
  if (split.days < available) return Math.max(0.5, 1 - 0.15 * (available - split.days));
  return Math.max(0, 1 - 0.45 * (split.days - available));
}

/** The nutrition goal nudges the training focus: a cut favours frequent full-body work, a bulk favours volume. */
function goalFit(split: Split, goal: UserProfile["goal"] | undefined): number {
  if (goal === "lose") return split.fit.focus.fat_loss;
  if (goal === "gain") return split.fit.focus.muscle;
  return 0.5 + split.fit.focus.general / 2;
}

/**
 * Ranks the seven splits for a person, deterministically. Score = weighted fit on days available (35),
 * experience (20), training focus blended with the nutrition goal (20), equipment (10), training each
 * muscle at least twice a week (10) and session length (5). Ties keep the catalogue order.
 */
export function rankSplits(prefs: TrainingPrefs, goal?: UserProfile["goal"]): RankedSplit[] {
  return SPLITS.map((split, order) => {
    const parts = {
      days: daysFit(split, prefs.daysPerWeek),
      experience: split.fit.experience[prefs.experience],
      focus: 0.7 * split.fit.focus[prefs.focus] + 0.3 * goalFit(split, goal),
      equipment: split.fit.equipment[prefs.equipment],
      frequency: split.frequency >= 2 ? 1 : 0.3,
      time: prefs.sessionMinutes >= split.typicalMinutes ? 1 : Math.max(0, 1 - (split.typicalMinutes - prefs.sessionMinutes) / 30),
    };
    const score = Math.round(Object.entries(parts).reduce((s, [k, v]) => s + v * WEIGHTS[k as keyof typeof WEIGHTS], 0));

    const reasons: { text: string; weight: number }[] = [];
    const cautions: string[] = [];
    if (parts.days === 1) reasons.push({ text: `Built for exactly ${split.days} days a week, the days you have.`, weight: WEIGHTS.days });
    else if (split.days < prefs.daysPerWeek) reasons.push({ text: `Needs ${split.days} of your ${prefs.daysPerWeek} days, leaving extra recovery.`, weight: WEIGHTS.days * parts.days * 0.8 });
    else cautions.push(`Needs ${split.days} days a week; you have ${prefs.daysPerWeek}, so some days would be squeezed or skipped.`);
    if (parts.experience >= 0.9) reasons.push({ text: `Suits ${EXPERIENCE_LABEL[prefs.experience]}.`, weight: WEIGHTS.experience * parts.experience });
    else if (parts.experience < 0.5) cautions.push(`Usually too much volume or complexity for ${EXPERIENCE_LABEL[prefs.experience]}.`);
    if (split.fit.focus[prefs.focus] >= 0.9) reasons.push({ text: `Strong fit for ${FOCUS_LABEL[prefs.focus]}.`, weight: WEIGHTS.focus * parts.focus });
    if (split.frequency >= 2) reasons.push({ text: `Trains each muscle ${split.frequency} times a week, which the research favours for growth.`, weight: WEIGHTS.frequency });
    else cautions.push("Each muscle only once a week, which builds less muscle than twice for most people.");
    if (parts.equipment < 0.7) cautions.push(`Relies on machines and isolation work that's hard with ${EQUIPMENT_LABEL[prefs.equipment]}.`);
    else if (prefs.equipment !== "full_gym" && parts.equipment >= 0.95) reasons.push({ text: `Works well with ${EQUIPMENT_LABEL[prefs.equipment]}.`, weight: WEIGHTS.equipment });
    if (parts.time < 1) cautions.push(`Sessions usually run about ${split.typicalMinutes} min; you have ${prefs.sessionMinutes}.`);

    return { split, score, order, reasons: reasons.sort((a, b) => b.weight - a.weight).map((r) => r.text), cautions };
  })
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map(({ order: _o, ...r }) => r);
}

/** One sentence on why the top split fits best, for the header of the ranking. */
export function whyTop(ranked: readonly RankedSplit[], prefs: TrainingPrefs): string {
  const [top, next] = ranked;
  if (!top) return "";
  const lead = `${top.split.name} fits you best: ${prefs.daysPerWeek} days a week, ${prefs.experience}, focused on ${FOCUS_LABEL[prefs.focus]} with ${EQUIPMENT_LABEL[prefs.equipment]}.`;
  return next ? `${lead} It scores ${top.score} against ${next.score} for ${next.split.name}.` : lead;
}
