import { round } from "@/domain/base";
import type { DaySummary } from "@/domain/summary";
import { displayWeight, unitLabels, type UnitSystem } from "@/domain/units";
import type { Fact } from "@/domain/assist";

const avg = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * The only numbers a coaching reply may use: the user's own day and last-7-days data, rounded as
 * the app shows them and in the user's units. Missing data is left out, never sent as 0.
 * `week` is the 7 day summaries ending on `today`'s date (today included).
 */
export function coachingFacts(today: DaySummary, week: readonly DaySummary[], units: UnitSystem): Fact[] {
  const facts: Fact[] = [];
  const add = (id: string, label: string, value: number | null | undefined, unit: string) => {
    if (value !== null && value !== undefined) facts.push({ id, label, value, unit });
  };
  const weight = (kg: number | null) => (kg === null ? null : displayWeight(kg, units).value);
  const wUnit = unitLabels(units).weight;

  const n = today.nutrition;
  if (!n.logged) add("meals_logged_today", "Meals logged today", 0, "meals");
  else {
    add("kcal_today", "Calories eaten today", n.totals.kcal, "kcal");
    add("protein_today", "Protein eaten today", n.totals.proteinG, "g");
    add("carbs_today", "Carbs eaten today", n.totals.carbsG, "g");
    add("fat_today", "Fat eaten today", n.totals.fatG, "g");
    // Facts are never negative, so the wording carries the direction and the grounding check can't be fooled by a dropped sign.
    if (n.remainingKcal !== null && n.remainingKcal >= 0) add("kcal_remaining", "Calories left in today's target", n.remainingKcal, "kcal");
    if (n.remainingKcal !== null && n.remainingKcal < 0) add("kcal_over_target", "Calories over today's target", -n.remainingKcal, "kcal");
  }
  add("kcal_target", "Daily calorie target", n.target?.kcal, "kcal");
  add("protein_target", "Daily protein target", n.target?.proteinG, "g");

  add("sets_today", "Working sets today", today.training.sessions ? today.training.completedSets : undefined, "sets");
  add("volume_today", "Strength volume today", today.training.volumeKg ? weight(today.training.volumeKg) : undefined, wUnit);
  add("weight_today", "Weigh-in today", weight(today.weight.kg), wUnit);
  add("weight_trend", "7-day weight trend", weight(today.weight.trendKg), wUnit);

  const due = today.habits.filter((h) => h.due);
  if (due.length) {
    add("habits_due_today", "Habits due today", due.length, "habits");
    add("habits_done_today", "Habits done today", due.filter((h) => h.complete).length, "habits");
  }

  const logged = week.filter((d) => d.nutrition.logged);
  add("days_logged_7d", "Days with meals logged, last 7 days", logged.length, "days");
  const kcal = avg(logged.map((d) => d.nutrition.totals.kcal));
  const protein = avg(logged.map((d) => d.nutrition.totals.proteinG));
  add("avg_kcal_7d", "Average calories on logged days, last 7 days", kcal === null ? null : Math.round(kcal), "kcal");
  add("avg_protein_7d", "Average protein on logged days, last 7 days", protein === null ? null : round(protein, 0), "g");
  add("sessions_7d", "Workouts, last 7 days", week.reduce((s, d) => s + d.training.sessions, 0), "workouts");

  const start = weight(week[0]?.weight.trendKg ?? null);
  const end = weight(today.weight.trendKg);
  if (start !== null && end !== null) {
    const change = round(end - start, 1);
    const since = `since ${week[0]!.localDate}`;
    if (change < 0) add("weight_trend_down", `Weight trend lost ${since}`, -change, wUnit);
    else if (change > 0) add("weight_trend_up", `Weight trend gained ${since}`, change, wUnit);
    else add("weight_trend_steady", `Weight trend change ${since}`, 0, wUnit);
  }
  return facts;
}
