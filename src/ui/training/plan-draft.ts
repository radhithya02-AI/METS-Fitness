import { newId } from "@/domain/ids";
import type { PlanDay, TrainingPlan } from "@/domain/training/plan";
import { num, str } from "../forms";

export type ExerciseRow = { id: string; name: string; sets: string; repsMin: string; repsMax: string };
export type PlanDraft = { days: (Omit<PlanDay, "exercises"> & { exercises: ExerciseRow[] })[]; schedule: (string | null)[] };

export const planToDraft = (p: Pick<TrainingPlan, "days" | "schedule">): PlanDraft => ({
  schedule: [...p.schedule],
  days: p.days.map((d) => ({ ...d, exercises: d.exercises.map((e) => ({ id: newId(), name: e.name, sets: str(e.sets), repsMin: str(e.repsMin), repsMax: str(e.repsMax) })) })),
});

/**
 * The plan to validate. Blank rows are dropped; rest times are kept for exercises whose name didn't
 * change, so a coach plan keeps its rest guidance through edits.
 */
export function draftToPlan(d: PlanDraft, base: TrainingPlan): unknown {
  const rest = new Map(base.days.flatMap((day) => day.exercises.map((e) => [`${day.key}:${e.name}`, e.restSec] as const)));
  return {
    ...base,
    schedule: d.schedule,
    days: d.days.map((day) => ({
      key: day.key,
      name: day.name,
      focus: day.focus,
      muscles: day.muscles,
      exercises: day.exercises
        .filter((r) => r.name.trim() || r.sets || r.repsMin || r.repsMax)
        .map((r) => {
          const restSec = rest.get(`${day.key}:${r.name}`);
          return { name: r.name, sets: num(r.sets), repsMin: num(r.repsMin), repsMax: num(r.repsMax), ...(restSec !== undefined && { restSec }) };
        }),
    })),
  };
}
