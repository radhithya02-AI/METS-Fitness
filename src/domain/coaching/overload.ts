import { round } from "../base";
import type { WorkoutSession } from "../workout";

/** One past session of an exercise: its working sets, oldest session first in a history. */
type PastSets = { localDate: string; sets: { reps: number; weightKg: number }[] };

export type NextTarget = { weightKg: number; reps: number; action: "add_load" | "add_reps" | "repeat" | "deload"; reason: string };

const LOWER = /squat|deadlift|leg press|lunge|hip thrust|step-up|calf|rdl|hinge|glute bridge/i;
const DELOAD = 0.9;

/**
 * Smallest real plate jump: 5 kg for lower-body lifts, 2.5 kg otherwise, stepping down to 2.5 then 1 kg
 * when the usual jump would be more than 10% of the load. Jumps stay on plate sizes (no 4 kg steps).
 */
function increment(name: string, weightKg: number): number {
  const steps = LOWER.test(name) ? [5, 2.5, 1] : [2.5, 1];
  return steps.find((s) => s <= weightKg * 0.1) ?? 1;
}

/** Working sets of an exercise in each completed session, oldest first. */
export function historyFor(exerciseId: string, workouts: readonly WorkoutSession[]): PastSets[] {
  return workouts
    .filter((w) => w.status === "completed")
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .flatMap((w) => {
      const sets = w.exercises
        .filter((e) => e.exerciseId === exerciseId && e.exerciseKind === "strength")
        .flatMap((e) => e.sets.filter((s) => s.completed && !s.isWarmup && s.reps !== undefined).map((s) => ({ reps: s.reps!, weightKg: s.weightKg ?? 0 })));
      return sets.length ? [{ localDate: w.localDate, sets }] : [];
    });
}

/**
 * Double progression, the most reliable overload rule for most lifters: stay at a weight and add reps
 * until every working set reaches the top of the range, then add the smallest plate jump and drop back
 * to the bottom. Two sessions in a row with a set below the range means fatigue: take 10% off.
 * Bodyweight moves (0 kg) progress by reps only. Returns null with no history.
 */
export function nextTarget(name: string, history: readonly PastSets[], range: { repsMin: number; repsMax: number }): NextTarget | null {
  const last = history.at(-1);
  if (!last) return null;
  const top = Math.max(...last.sets.map((s) => s.weightKg));
  const atTop = last.sets.filter((s) => s.weightKg === top);
  const lowest = Math.min(...atTop.map((s) => s.reps));
  const missed = (h: PastSets | undefined) => Boolean(h && h.sets.some((s) => s.reps < range.repsMin));

  if (missed(last) && missed(history.at(-2)) && top > 0) {
    const weightKg = round(top * DELOAD, 1);
    return { weightKg, reps: range.repsMin, action: "deload", reason: `Below ${range.repsMin} reps two sessions running: take 10% off and build back up.` };
  }
  if (lowest >= range.repsMax) {
    if (top === 0) return { weightKg: 0, reps: lowest + 1, action: "add_reps", reason: `Every set hit ${range.repsMax}+. Go for ${lowest + 1}, or add load.` };
    const weightKg = round(top + increment(name, top), 1);
    return { weightKg, reps: range.repsMin, action: "add_load", reason: `Every set hit ${range.repsMax}: add the smallest jump.` };
  }
  if (lowest < range.repsMin) return { weightKg: top, reps: range.repsMin, action: "repeat", reason: `Same load: aim for ${range.repsMin} on every set.` };
  return { weightKg: top, reps: lowest + 1, action: "add_reps", reason: `Same load: beat ${lowest} reps on every set.` };
}
