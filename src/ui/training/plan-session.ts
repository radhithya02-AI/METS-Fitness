import type { Stored } from "@/domain/entities";
import { newId } from "@/domain/ids";
import { ok, type Result } from "@/domain/result";
import type { PlanDay, TrainingPlan } from "@/domain/training/plan";
import type { TrainingPrefs } from "@/domain/training/splits";
import type { UserProfile } from "@/domain/profile";
import type { NextTarget } from "@/domain/coaching/overload";
import { historyFor, nextTarget } from "@/domain/coaching/overload";
import { weightForInput, type UnitSystem } from "@/domain/units";
import type { WorkoutSession } from "@/domain/workout";
import { str } from "../forms";
import { emptySet, newWorkoutDraft, type WorkoutDraft } from "./workout-draft";

type Catalog = readonly Pick<Stored<"exercises">, "id" | "name">[];
type CreateExercise<T extends { id: string; name: string }> = (value: { id: string; name: string; kind: "strength"; primaryMuscles: string[] }) => Promise<Result<{ data: T }>>;

const key = (name: string) => name.trim().toLowerCase();

/**
 * Exercise ids for a plan day's exercises: existing catalogue entries by name (case-insensitive), and
 * new strength exercises for the rest. Stops at the first failed create so nothing is half-logged.
 */
export async function ensureExercises<T extends { id: string; name: string }>(names: readonly string[], catalog: Catalog, create: CreateExercise<T>): Promise<Result<{ ids: Map<string, string>; created: T[] }>> {
  const ids = new Map(catalog.map((e) => [key(e.name), e.id]));
  const created: T[] = [];
  for (const name of names) {
    if (ids.has(key(name))) continue;
    const r = await create({ id: newId(), name, kind: "strength", primaryMuscles: [] });
    if (!r.ok) return r;
    created.push(r.value.data);
    ids.set(key(name), r.value.data.id);
  }
  return ok({ ids: new Map(names.map((n) => [n, ids.get(key(n))!])), created });
}

/** Next weight and reps for each exercise in the plan that has history, keyed by exercise name. */
export function progressionFor(plan: Pick<TrainingPlan, "days">, catalog: Catalog, workouts: readonly WorkoutSession[]): Map<string, NextTarget> {
  const ids = new Map(catalog.map((e) => [key(e.name), e.id]));
  const out = new Map<string, NextTarget>();
  for (const day of plan.days) {
    for (const e of day.exercises) {
      const id = ids.get(key(e.name));
      const next = id ? nextTarget(e.name, historyFor(id, workouts), e) : null;
      if (next) out.set(e.name, next);
    }
  }
  return out;
}

/**
 * A workout form pre-filled from a plan day: one exercise per planned one. Sets use the overload
 * autopilot's weight and reps when there is history, otherwise the bottom of the rep range, so the
 * first session leaves room to progress.
 */
export function sessionDraft(day: PlanDay, ids: ReadonlyMap<string, string>, localDate: string, time: string, progression: ReadonlyMap<string, NextTarget> = new Map(), units: UnitSystem = "metric"): WorkoutDraft {
  return {
    ...newWorkoutDraft(localDate, time),
    title: day.name,
    planDayKey: day.key,
    exercises: day.exercises.map((e) => ({
      exerciseId: ids.get(e.name)!,
      exerciseKind: "strength",
      sets: Array.from({ length: e.sets }, () => {
        const next = progression.get(e.name);
        return { ...emptySet(), reps: String(next?.reps ?? e.repsMin), weight: next && next.weightKg > 0 ? str(weightForInput(next.weightKg, units)) : "" };
      }),
    })),
  };
}

/** Starting preferences: the current plan's, or sensible defaults with the focus taken from the nutrition goal. */
export function defaultPrefs(plan: Pick<TrainingPlan, "prefs"> | null, goal: UserProfile["goal"] | undefined): TrainingPrefs {
  if (plan) return plan.prefs;
  const focus = goal === "lose" ? "fat_loss" : goal === "gain" ? "muscle" : "general";
  return { daysPerWeek: 4, experience: "beginner", equipment: "full_gym", focus, sessionMinutes: 60 };
}

export const repsLabel = (e: { repsMin: number; repsMax: number }) => (e.repsMin === e.repsMax ? `${e.repsMin}` : `${e.repsMin}–${e.repsMax}`);
