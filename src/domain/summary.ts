import { z } from "zod";
import { round } from "./base";
import { habitKindSchema, isComplete, isDueOn, type Habit, type HabitLog } from "./habit";
import { sumMacros, type MealEntry } from "./meal";
import { dayTarget } from "./coaching/day-target";
import { targetFor, type NutritionTarget } from "./profile";
import type { TrainingPlan } from "./training/plan";
import { localDateSchema } from "./time";
import { dailyWeights, trendOn, type WeightLog } from "./weight";
import { sessionVolumeKg, type WorkoutSession } from "./workout";

const macros = z.object({ kcal: z.number(), proteinG: z.number(), carbsG: z.number(), fatG: z.number() });

/** Read-only view of one day, calculated from logs on every read so it is never stale. */
export const daySummarySchema = z.object({
  localDate: localDateSchema,
  nutrition: z.object({
    /** False means "not logged", which the UI shows differently from 0 kcal. */
    logged: z.boolean(),
    totals: macros,
    target: macros.nullable(),
    remainingKcal: z.number().nullable(),
  }),
  training: z.object({ sessions: z.number().int(), completedSets: z.number().int(), volumeKg: z.number() }),
  weight: z.object({ kg: z.number().nullable(), trendKg: z.number().nullable() }),
  habits: z.array(
    z.object({ habitId: z.string(), name: z.string(), kind: habitKindSchema, target: z.number().optional(), unit: z.string().optional(), due: z.boolean(), value: z.number(), complete: z.boolean() }),
  ),
});
export type DaySummary = z.infer<typeof daySummarySchema>;

export type DayInputs = {
  localDate: string;
  targets: readonly NutritionTarget[];
  meals: readonly MealEntry[];
  workouts: readonly WorkoutSession[];
  /** Readings from at least the 7 days ending on localDate, for the trend. */
  weights: readonly WeightLog[];
  habits: readonly Habit[];
  habitLogs: readonly HabitLog[];
  /** The active training plan: the day's target follows its training and rest days. */
  plan?: Pick<TrainingPlan, "schedule" | "days"> | null;
};

export function daySummary(input: DayInputs): DaySummary {
  const { localDate } = input;
  const meals = input.meals.filter((m) => m.localDate === localDate);
  const totals = sumMacros(meals.flatMap((m) => m.items));
  const base = targetFor(localDate, input.targets);
  const target = base && dayTarget(base, input.plan ?? null, localDate);
  const workouts = input.workouts.filter((w) => w.localDate === localDate && w.status !== "planned");
  const daily = dailyWeights(input.weights);
  const values = new Map(input.habitLogs.filter((l) => l.localDate === localDate).map((l) => [l.habitId, l.value]));

  return {
    localDate,
    nutrition: {
      logged: meals.length > 0,
      totals,
      target: target && { kcal: target.kcal, proteinG: target.proteinG, carbsG: target.carbsG, fatG: target.fatG },
      remainingKcal: target ? target.kcal - totals.kcal : null,
    },
    training: {
      sessions: workouts.length,
      completedSets: workouts.reduce((n, w) => n + w.exercises.reduce((m, e) => m + e.sets.filter((s) => s.completed && !s.isWarmup).length, 0), 0),
      volumeKg: round(workouts.reduce((v, w) => v + sessionVolumeKg(w), 0), 1),
    },
    weight: { kg: daily.get(localDate) ?? null, trendKg: trendOn(localDate, daily) },
    habits: input.habits
      .filter((h) => !h.archivedAt)
      .map((h) => {
        const value = values.get(h.id) ?? 0;
        return { habitId: h.id, name: h.name, kind: h.kind, target: h.target, unit: h.unit, due: isDueOn(h, localDate), value, complete: isComplete(h, value) };
      }),
  };
}
