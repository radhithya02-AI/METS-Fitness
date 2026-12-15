import { z } from "zod";
import { idSchema, text } from "../base";
import { addDays, dayOfWeek, localDateSchema } from "../time";
import { DAY_FOCI, MUSCLES, trainingPrefsSchema, weekSchedule, type DayFocus, type Equipment, type Muscle, type Split, type SplitDay, type TrainingPrefs } from "./splits";

const plannedExerciseSchema = z
  .object({
    name: text(1, 80),
    sets: z.number().int().min(1).max(10),
    repsMin: z.number().int().min(1).max(100),
    repsMax: z.number().int().min(1).max(100),
    restSec: z.number().int().min(0).max(600).optional(),
  })
  .refine((e) => e.repsMax >= e.repsMin, { path: ["repsMax"], message: "Top of the rep range is below the bottom." });
type PlannedExercise = z.output<typeof plannedExerciseSchema>;

const planDaySchema = z.object({
  key: text(1, 12),
  name: text(1, 40),
  focus: z.enum(DAY_FOCI),
  muscles: z.array(z.enum(MUSCLES)).max(MUSCLES.length).default([]),
  exercises: z.array(plannedExerciseSchema).max(15),
});
export type PlanDay = z.output<typeof planDaySchema>;

/**
 * A person's active training plan: the split they chose (built-in or their own), how it sits on the week,
 * and each day's exercises. `coach` plans are generated from the profile; `manual` ones are built by hand.
 */
export const trainingPlanInput = z
  .object({
    id: idSchema,
    splitId: text(1, 40),
    splitName: text(1, 60),
    mode: z.enum(["coach", "manual"]),
    prefs: trainingPrefsSchema,
    days: z.array(planDaySchema).min(1).max(7),
    /** Monday first. A day key on training days, null on rest days. */
    schedule: z.array(text(1, 12).nullable()).length(7),
    startedOn: localDateSchema,
    active: z.boolean().default(true),
  })
  .superRefine((p, ctx) => {
    const keys = p.days.map((d) => d.key);
    if (new Set(keys).size !== keys.length) ctx.addIssue({ code: "custom", path: ["days"], message: "Each day needs its own key." });
    p.schedule.forEach((k, i) => {
      if (k !== null && !keys.includes(k)) ctx.addIssue({ code: "custom", path: ["schedule", i], message: "That day isn't in the plan." });
    });
    if (p.schedule.every((k) => k === null)) ctx.addIssue({ code: "custom", path: ["schedule"], message: "Plan at least one training day." });
  });
export type TrainingPlan = z.output<typeof trainingPlanInput>;

/** A split someone builds themselves: named days with the muscles each trains. */
export const customSplitSchema = z.object({
  name: text(1, 60),
  days: z.array(z.object({ name: text(1, 40), muscles: z.array(z.enum(MUSCLES)).min(1).max(MUSCLES.length) })).min(1).max(7),
});
export type CustomSplit = z.output<typeof customSplitSchema>;

/** A custom split as a rotation, so it ranks, schedules and plans like a built-in one. */
export function customRotation(c: CustomSplit): SplitDay[] {
  return c.days.map((d, i) => ({ key: `D${i + 1}`, name: d.name, focus: "custom", muscles: d.muscles }));
}

// ---------------------------------------------------------------------------------- exercise library

type Pattern =
  | "squat" | "hinge" | "deadlift" | "split_squat" | "leg_press" | "quad_iso" | "ham_curl" | "hip_thrust" | "calf"
  | "bench" | "incline" | "fly" | "ohp" | "lateral" | "rear_delt" | "triceps" | "triceps2"
  | "row" | "cable_row" | "vertical_pull" | "biceps" | "hammer" | "core" | "core2";

/** Exercise per pattern for a full gym, dumbbells at home, and bodyweight only. */
const LIBRARY: Record<Pattern, readonly [gym: string, dumbbells: string, bodyweight: string]> = {
  squat: ["Back squat", "Goblet squat", "Bodyweight squat"],
  hinge: ["Romanian deadlift", "Dumbbell Romanian deadlift", "Single-leg hip hinge"],
  deadlift: ["Deadlift", "Dumbbell deadlift", "Single-leg Romanian deadlift"],
  split_squat: ["Bulgarian split squat", "Dumbbell Bulgarian split squat", "Bulgarian split squat"],
  leg_press: ["Leg press", "Dumbbell step-up", "Step-up"],
  quad_iso: ["Leg extension", "Heels-elevated goblet squat", "Cyclist squat"],
  ham_curl: ["Lying leg curl", "Dumbbell leg curl", "Sliding leg curl"],
  hip_thrust: ["Barbell hip thrust", "Dumbbell hip thrust", "Single-leg glute bridge"],
  calf: ["Standing calf raise", "Dumbbell calf raise", "Single-leg calf raise"],
  bench: ["Barbell bench press", "Dumbbell bench press", "Push-up"],
  incline: ["Incline dumbbell press", "Incline dumbbell press", "Feet-elevated push-up"],
  fly: ["Cable fly", "Dumbbell fly", "Wide push-up"],
  ohp: ["Overhead press", "Seated dumbbell shoulder press", "Pike push-up"],
  lateral: ["Cable lateral raise", "Dumbbell lateral raise", "Prone Y-raise"],
  rear_delt: ["Face pull", "Reverse dumbbell fly", "Prone T-raise"],
  triceps: ["Cable triceps pushdown", "Overhead dumbbell triceps extension", "Bench dip"],
  triceps2: ["EZ-bar skull crusher", "Dumbbell skull crusher", "Close-grip push-up"],
  row: ["Barbell row", "One-arm dumbbell row", "Inverted row"],
  cable_row: ["Seated cable row", "Chest-supported dumbbell row", "Towel doorframe row"],
  vertical_pull: ["Lat pulldown", "Dumbbell pullover", "Pull-up"],
  biceps: ["EZ-bar curl", "Dumbbell curl", "Chin-up"],
  hammer: ["Cable hammer curl", "Hammer curl", "Towel isometric curl"],
  core: ["Hanging knee raise", "Dead bug", "Dead bug"],
  core2: ["Cable crunch", "Weighted reverse crunch", "Reverse crunch"],
};

const COMPOUND = new Set<Pattern>(["squat", "hinge", "deadlift", "split_squat", "leg_press", "hip_thrust", "bench", "incline", "ohp", "row", "cable_row", "vertical_pull"]);

/** Exercises for each kind of day, most important first. Sessions keep as many as fit the time. */
const DAY_PATTERNS: Record<Exclude<DayFocus, "custom">, readonly Pattern[]> = {
  full_a: ["squat", "bench", "row", "hinge", "lateral", "biceps", "core"],
  full_b: ["deadlift", "ohp", "vertical_pull", "split_squat", "incline", "triceps", "calf"],
  upper: ["bench", "row", "ohp", "vertical_pull", "lateral", "biceps", "triceps"],
  lower: ["squat", "hinge", "split_squat", "ham_curl", "calf", "core"],
  push: ["bench", "ohp", "incline", "lateral", "triceps", "fly"],
  pull: ["vertical_pull", "row", "cable_row", "rear_delt", "biceps", "hammer", "core"],
  legs: ["squat", "hinge", "leg_press", "ham_curl", "quad_iso", "calf"],
  power_upper: ["bench", "row", "ohp", "vertical_pull", "biceps", "triceps"],
  power_lower: ["squat", "deadlift", "leg_press", "ham_curl", "calf"],
  hyper_upper: ["incline", "cable_row", "lateral", "fly", "rear_delt", "biceps", "triceps"],
  hyper_lower: ["split_squat", "hinge", "quad_iso", "ham_curl", "hip_thrust", "calf"],
  chest_back: ["bench", "row", "incline", "vertical_pull", "fly", "cable_row", "core"],
  shoulders_arms: ["ohp", "lateral", "rear_delt", "biceps", "triceps", "hammer", "triceps2"],
  chest: ["bench", "incline", "fly", "triceps2", "triceps"],
  back: ["row", "vertical_pull", "cable_row", "rear_delt", "biceps", "hammer"],
  shoulders: ["ohp", "lateral", "rear_delt", "core", "core2"],
  arms: ["biceps", "triceps", "hammer", "triceps2", "core"],
};

const MUSCLE_PATTERNS: Record<Muscle, readonly Pattern[]> = {
  chest: ["bench", "incline", "fly"],
  back: ["row", "vertical_pull", "cable_row"],
  shoulders: ["ohp", "lateral", "rear_delt"],
  biceps: ["biceps", "hammer"],
  triceps: ["triceps", "triceps2"],
  quads: ["squat", "quad_iso", "split_squat"],
  hamstrings: ["hinge", "ham_curl"],
  glutes: ["hip_thrust", "split_squat"],
  calves: ["calf"],
  core: ["core", "core2"],
};

/** Patterns for a custom day: the first exercise of each muscle, then the second, and so on. */
function customPatterns(muscles: readonly Muscle[]): Pattern[] {
  const out: Pattern[] = [];
  for (let round = 0; round < 3; round++) {
    for (const m of muscles) {
      const p = MUSCLE_PATTERNS[m][round];
      if (p && !out.includes(p)) out.push(p);
    }
  }
  return out;
}

const EQUIPMENT_INDEX: Record<Equipment, 0 | 1 | 2> = { full_gym: 0, dumbbells: 1, bodyweight: 2 };
const POWER: ReadonlySet<DayFocus> = new Set(["power_upper", "power_lower"]);

/** Sets, reps and rest for an exercise, from its type, the day, the person's focus and experience. */
function scheme(pattern: Pattern, focus: DayFocus, prefs: TrainingPrefs): Omit<PlannedExercise, "name"> {
  const compound = COMPOUND.has(pattern);
  const extra = prefs.experience === "advanced" ? 1 : 0;
  if (POWER.has(focus) && compound) return { sets: (prefs.experience === "beginner" ? 3 : 4) + extra, repsMin: 3, repsMax: 5, restSec: 180 };
  if (prefs.focus === "strength" && compound) return { sets: 4, repsMin: 4, repsMax: 6, restSec: 180 };
  if (compound) return { sets: 3 + extra, repsMin: 6, repsMax: 10, restSec: 150 };
  if (pattern === "core" || pattern === "core2") return { sets: 3, repsMin: 10, repsMax: 15, restSec: 60 };
  return { sets: 3, repsMin: 10, repsMax: 15, restSec: 75 };
}

/**
 * Second days of a rotation (U2, L2, P2…) swap each lift for its partner, so the week trains the same
 * muscles through different movements: bench ↔ incline, squat ↔ deadlift, and so on. Pairs swap both
 * ways, so a day never ends up with the same exercise twice.
 */
const VARIANT: Partial<Record<Pattern, Pattern>> = Object.fromEntries(
  ([["bench", "incline"], ["row", "cable_row"], ["squat", "deadlift"], ["hinge", "hip_thrust"], ["split_squat", "leg_press"], ["core", "core2"], ["triceps", "triceps2"], ["biceps", "hammer"]] as const).flatMap(([a, b]) => [[a, b], [b, a]]),
);
const isSecondDay = (key: string) => /\D2$/.test(key);

/** How many exercises fit a session: about 9 minutes each including warm-up sets and rest. */
const exerciseCount = (minutes: number, available: number) => Math.max(3, Math.min(available, Math.round(minutes / 9)));

/** The coach's default day: exercises chosen for the equipment, trimmed to the session length. */
export function coachDay(day: SplitDay, prefs: TrainingPrefs): PlanDay {
  const base = day.focus === "custom" ? customPatterns(day.muscles) : DAY_PATTERNS[day.focus];
  const patterns = day.focus !== "custom" && isSecondDay(day.key) ? base.map((p) => VARIANT[p] ?? p) : base;
  const chosen = patterns.slice(0, exerciseCount(prefs.sessionMinutes, patterns.length));
  const seen = new Set<string>();
  const exercises: PlannedExercise[] = [];
  for (const p of chosen) {
    const name = LIBRARY[p][EQUIPMENT_INDEX[prefs.equipment]];
    if (seen.has(name)) continue;
    seen.add(name);
    exercises.push({ name, ...scheme(p, day.focus, prefs) });
  }
  return { key: day.key, name: day.name, focus: day.focus, muscles: [...day.muscles], exercises };
}

/** Training days used for a split: what it's built for, or fewer if that's all the person has. */
export const scheduledDays = (split: Pick<Split, "days">, prefs: TrainingPrefs) => Math.min(split.days, prefs.daysPerWeek);

/** A complete plan for a split. Coach mode fills each day; manual mode starts each day empty to build by hand. */
export function buildPlan(args: { id: string; split: Pick<Split, "id" | "name" | "days" | "rotation">; prefs: TrainingPrefs; mode: TrainingPlan["mode"]; today: string }): TrainingPlan {
  const { split, prefs, mode } = args;
  const schedule = weekSchedule(split.rotation, scheduledDays(split, prefs));
  const used = new Set(schedule.filter((k): k is string => k !== null));
  const days = split.rotation.filter((d) => used.has(d.key)).map((d) => (mode === "coach" ? coachDay(d, prefs) : { key: d.key, name: d.name, focus: d.focus, muscles: [...d.muscles], exercises: [] }));
  return { id: args.id, splitId: split.id, splitName: split.name, mode, prefs, days, schedule, startedOn: args.today, active: true };
}

/** Monday = 0 … Sunday = 6. */
export const mondayIndex = (localDate: string): number => (dayOfWeek(localDate) + 6) % 7;

/** The Monday on or before a day. */
export const weekStart = (localDate: string): string => addDays(localDate, -mondayIndex(localDate));

/** The plan day scheduled on a date, or null for a rest day. */
export function planDayOn(plan: Pick<TrainingPlan, "schedule" | "days">, localDate: string): PlanDay | null {
  const key = plan.schedule[mondayIndex(localDate)];
  return key ? (plan.days.find((d) => d.key === key) ?? null) : null;
}

/** The plan currently in force: the newest active one. */
export function activePlan<P extends Pick<TrainingPlan, "active" | "startedOn"> & { updatedAt?: string }>(plans: readonly P[]): P | null {
  return [...plans].filter((p) => p.active).sort((a, b) => (b.updatedAt ?? b.startedOn).localeCompare(a.updatedAt ?? a.startedOn))[0] ?? null;
}
