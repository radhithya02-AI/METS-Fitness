import type { MealEntry } from "../meal";
import { addDays } from "../time";
import { dailyWeights, slopeKgPerDay, type WeightLog } from "../weight";

const KCAL_PER_KG = 7700;
const WINDOW_DAYS = 28;
/** A day under this is probably a partly logged day, which would make TDEE look too low. */
const MIN_DAY_KCAL = 800;
const MIN_LOGGED_DAYS = 10;
const MIN_WEIGHT_SPAN_DAYS = 10;

export type MeasuredTdee = {
  kcal: number;
  /** Average logged intake and weight change behind the estimate. */
  avgIntakeKcal: number;
  kgPerWeek: number;
  loggedDays: number;
  confidence: "medium" | "high";
};

/**
 * Energy use measured from the user's own data, not a formula: over the last 28 days, average intake on
 * fully logged days minus the energy stored or released by the weight trend (least-squares slope ×
 * 7,700 kcal/kg). This catches the 10-20% error Mifflin-St Jeor and activity factors have for many
 * people, and adapts as metabolism and activity change. Null until there are 10 logged days and
 * weigh-ins spanning 10 days.
 */
export function measuredTdee(meals: readonly Pick<MealEntry, "localDate" | "items">[], weights: readonly WeightLog[], today: string): MeasuredTdee | null {
  const from = addDays(today, -(WINDOW_DAYS - 1));
  // Today is usually still being logged, so it's left out.
  const perDay = new Map<string, number>();
  for (const m of meals) {
    if (m.localDate < from || m.localDate >= today) continue;
    perDay.set(m.localDate, (perDay.get(m.localDate) ?? 0) + m.items.reduce((s, i) => s + i.kcal, 0));
  }
  const days = [...perDay.values()].filter((k) => k >= MIN_DAY_KCAL);
  if (days.length < MIN_LOGGED_DAYS) return null;
  const slope = slopeKgPerDay(dailyWeights(weights.filter((w) => w.localDate >= from && w.localDate <= today)), MIN_WEIGHT_SPAN_DAYS);
  if (slope === null) return null;
  const avgIntakeKcal = Math.round(days.reduce((s, k) => s + k, 0) / days.length);
  return {
    kcal: Math.round(avgIntakeKcal - slope * KCAL_PER_KG),
    avgIntakeKcal,
    kgPerWeek: Math.round(slope * 7 * 100) / 100,
    loggedDays: days.length,
    confidence: days.length >= 20 ? "high" : "medium",
  };
}
