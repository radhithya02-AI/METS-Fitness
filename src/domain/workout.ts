import { z } from "zod";
import { fixed, idSchema, logFields, round, text } from "./base";
import { instantSchema } from "./time";

export const EXERCISE_KINDS = ["strength", "cardio", "mobility"] as const;

export const exerciseInput = z.object({
  id: idSchema,
  name: text(1, 80),
  kind: z.enum(EXERCISE_KINDS),
  primaryMuscles: z.array(text(1, 40)).max(10).default([]),
  equipment: text(1, 40).optional(),
});

const setEntry = z.object({
  reps: z.number().int().min(0).max(100).optional(),
  /** 0 = bodyweight. Stored at 0.01 kg so plates entered in pounds stay exact. */
  weightKg: fixed(0, 500, 2).optional(),
  rpe: z.number().min(1).max(10).multipleOf(0.5).optional(),
  durationSec: z.number().int().min(1).max(86_400).optional(),
  distanceM: fixed(0, 1_000_000, 1).optional(),
  isWarmup: z.boolean().default(false),
  completed: z.boolean().default(true),
});

const workoutExercise = z
  .object({
    exerciseId: idSchema,
    /** Copied from the catalog so sets validate without a lookup, and history survives catalog edits. */
    exerciseKind: z.enum(EXERCISE_KINDS),
    sets: z.array(setEntry).min(1).max(50),
  })
  .superRefine((we, ctx) => {
    we.sets.forEach((s, i) => {
      if (we.exerciseKind === "strength" && s.reps === undefined) {
        ctx.addIssue({ code: "custom", path: ["sets", i, "reps"], message: "Strength sets need reps." });
      }
      if (we.exerciseKind === "cardio" && s.durationSec === undefined && s.distanceM === undefined) {
        ctx.addIssue({ code: "custom", path: ["sets", i], message: "Cardio sets need a duration or a distance." });
      }
    });
  });

const MAX_SESSION_HOURS = 6;

export const workoutSessionInput = z
  .object({
    ...logFields,
    title: text(1, 80).optional(),
    endedAt: instantSchema.optional(),
    status: z.enum(["planned", "in_progress", "completed"]),
    notes: z.string().max(2000).optional(),
    /** The training plan day this session followed, e.g. "U1". */
    planDayKey: text(1, 12).optional(),
    /** Array order is the order in the session. */
    exercises: z.array(workoutExercise).max(40),
  })
  .superRefine((w, ctx) => {
    if (!w.endedAt) return;
    const ms = Date.parse(w.endedAt) - Date.parse(w.occurredAt);
    if (ms < 0) ctx.addIssue({ code: "custom", path: ["endedAt"], message: "End time is before the start." });
    else if (ms > MAX_SESSION_HOURS * 3_600_000) ctx.addIssue({ code: "custom", path: ["endedAt"], message: `Sessions can last at most ${MAX_SESSION_HOURS} hours.` });
  });
export type WorkoutSession = z.output<typeof workoutSessionInput>;

/** Training volume in kg: reps × weight over completed, non-warm-up strength sets. */
export function sessionVolumeKg(w: WorkoutSession): number {
  let total = 0;
  for (const ex of w.exercises) {
    if (ex.exerciseKind !== "strength") continue;
    for (const s of ex.sets) if (s.completed && !s.isWarmup) total += (s.reps ?? 0) * (s.weightKg ?? 0);
  }
  return total;
}

export type SessionTotals = { workingSets: number; volumeKg: number; cardioSec: number; distanceM: number };

/** Per-session totals for lists: working sets, strength volume, and cardio time and distance. */
export function sessionTotals(w: WorkoutSession): SessionTotals {
  let workingSets = 0;
  let cardioSec = 0;
  let distanceM = 0;
  for (const ex of w.exercises) {
    for (const s of ex.sets) {
      if (!s.completed || s.isWarmup) continue;
      workingSets++;
      if (ex.exerciseKind === "cardio") {
        cardioSec += s.durationSec ?? 0;
        distanceM += s.distanceM ?? 0;
      }
    }
  }
  return { workingSets, volumeKg: round(sessionVolumeKg(w), 1), cardioSec, distanceM: round(distanceM, 1) };
}
