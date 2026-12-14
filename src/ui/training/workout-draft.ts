import type { WorkoutAssist } from "@/domain/assist";
import { newId } from "@/domain/ids";
import { distanceToM, weightForInput, mToDistance, weightToKg, type UnitSystem } from "@/domain/units";
import type { WorkoutSession } from "@/domain/workout";
import { num, str, timeOf, toInstant } from "../forms";

type Kind = WorkoutSession["exercises"][number]["exerciseKind"];

export type SetDraft = {
  reps: string;
  /** In kg or lb, following the profile's units. */
  weight: string;
  rpe: string;
  minutes: string;
  /** In km or miles. */
  distance: string;
  isWarmup: boolean;
  completed: boolean;
};

export type ExerciseDraft = { exerciseId: string; exerciseKind: Kind; sets: SetDraft[] };

export type WorkoutDraft = {
  id: string;
  localDate: string;
  time: string;
  durationMin: string;
  title: string;
  status: WorkoutSession["status"];
  notes: string;
  exercises: ExerciseDraft[];
  source?: WorkoutSession["source"];
  /** The plan day this session follows, when started from the plan. */
  planDayKey?: string;
};

export const emptySet = (): SetDraft => ({ reps: "", weight: "", rpe: "", minutes: "", distance: "", isWarmup: false, completed: true });

/** A new set starts as a copy of the last one, since most sets repeat the previous load. */
export const nextSet = (sets: readonly SetDraft[]): SetDraft => {
  const last = sets.at(-1);
  return last ? { ...last, isWarmup: false, completed: true } : emptySet();
};

export const newWorkoutDraft = (localDate: string, time: string): WorkoutDraft => ({
  id: newId(),
  localDate,
  time,
  durationMin: "",
  title: "",
  status: "completed",
  notes: "",
  exercises: [],
});

type SetValues = { reps?: number; weightKg?: number; rpe?: number; durationSec?: number; distanceM?: number };

function setToDraft(s: SetValues, units: UnitSystem): SetDraft {
  return {
    reps: str(s.reps),
    weight: s.weightKg === undefined ? "" : str(weightForInput(s.weightKg, units)),
    rpe: str(s.rpe),
    minutes: s.durationSec === undefined ? "" : str(Math.round((s.durationSec / 60) * 10) / 10),
    distance: s.distanceM === undefined ? "" : str(mToDistance(s.distanceM, units)),
    isWarmup: false,
    completed: true,
  };
}

/** Adds assistant results to the form as editable exercises, after any already there. */
export function withAssistExercises(d: WorkoutDraft, exercises: WorkoutAssist["exercises"], units: UnitSystem): WorkoutDraft {
  const added = exercises.map((e): ExerciseDraft => ({ exerciseId: e.exerciseId, exerciseKind: e.exerciseKind, sets: e.sets.map((s) => setToDraft(s, units)) }));
  return { ...d, source: "ai_parsed", exercises: [...d.exercises, ...added] };
}

export function workoutToDraft(w: WorkoutSession, units: UnitSystem): WorkoutDraft {
  const minutes = w.endedAt ? Math.round((Date.parse(w.endedAt) - Date.parse(w.occurredAt)) / 60_000) : undefined;
  return {
    id: w.id,
    localDate: w.localDate,
    time: timeOf(w.occurredAt),
    durationMin: str(minutes),
    title: w.title ?? "",
    status: w.status,
    notes: w.notes ?? "",
    source: w.source,
    ...(w.planDayKey && { planDayKey: w.planDayKey }),
    exercises: w.exercises.map((e) => ({
      exerciseId: e.exerciseId,
      exerciseKind: e.exerciseKind,
      sets: e.sets.map((s) => ({ ...setToDraft(s, units), isWarmup: s.isWarmup, completed: s.completed })),
    })),
  };
}

/** Only the fields that matter for the kind are sent, in metric, for the shared schema to check. */
function setToValue(s: SetDraft, kind: Kind, units: UnitSystem) {
  const weight = num(s.weight);
  const minutes = num(s.minutes);
  const distance = num(s.distance);
  const strength = kind === "strength";
  return {
    ...(strength && { reps: num(s.reps), ...(weight !== undefined && { weightKg: weightToKg(weight, units) }), ...(num(s.rpe) !== undefined && { rpe: num(s.rpe) }) }),
    ...(!strength && minutes !== undefined && { durationSec: Math.round(minutes * 60) }),
    ...(kind === "cardio" && distance !== undefined && { distanceM: distanceToM(distance, units) }),
    isWarmup: s.isWarmup,
    completed: s.completed,
  };
}

export function draftToWorkout(d: WorkoutDraft, units: UnitSystem): unknown {
  const occurredAt = toInstant(d.localDate, d.time);
  const minutes = num(d.durationMin);
  return {
    id: d.id,
    localDate: d.localDate,
    occurredAt,
    ...(minutes !== undefined && { endedAt: new Date(Date.parse(occurredAt) + minutes * 60_000).toISOString() }),
    ...(d.title.trim() && { title: d.title.trim() }),
    status: d.status,
    ...(d.notes.trim() && { notes: d.notes.trim() }),
    ...(d.source && { source: d.source }),
    ...(d.planDayKey && { planDayKey: d.planDayKey }),
    exercises: d.exercises.map((e) => ({ exerciseId: e.exerciseId, exerciseKind: e.exerciseKind, sets: e.sets.map((s) => setToValue(s, e.exerciseKind, units)) })),
  };
}
