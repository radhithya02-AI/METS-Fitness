import { z } from "zod";

/**
 * The seven built-in training splits. Each split is a rotation of named days; the schedule places them
 * on weekdays with rest days between. Rationale summarises the evidence used for ranking:
 * - Hitting each muscle about twice a week builds more muscle than once, at the same weekly sets
 *   (Schoenfeld et al. 2016, Sports Med); with volume equated frequency matters less (2019), so a
 *   split is mainly a way to fit 10-20 weekly sets per muscle into the days a person has.
 * - Beginners progress fastest on frequent practice of a few compound lifts (full body).
 * - Strength needs low-rep heavy work on the main lifts more than once a week (PHUL, upper/lower).
 */

export const MUSCLES = ["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "glutes", "calves", "core"] as const;
export type Muscle = (typeof MUSCLES)[number];

/** What a day trains, which also picks its exercises in the coach plan. */
export const DAY_FOCI = [
  "full_a", "full_b", "upper", "lower", "push", "pull", "legs", "power_upper", "power_lower", "hyper_upper", "hyper_lower",
  "chest_back", "shoulders_arms", "chest", "back", "shoulders", "arms", "custom",
] as const;
export type DayFocus = (typeof DAY_FOCI)[number];

export const EXPERIENCE = ["beginner", "intermediate", "advanced"] as const;
export const EQUIPMENT = ["full_gym", "dumbbells", "bodyweight"] as const;
export const TRAINING_FOCUS = ["muscle", "strength", "fat_loss", "general"] as const;
export type Experience = (typeof EXPERIENCE)[number];
export type Equipment = (typeof EQUIPMENT)[number];
export type TrainingFocus = (typeof TRAINING_FOCUS)[number];

export const trainingPrefsSchema = z.object({
  daysPerWeek: z.number().int().min(2).max(7),
  experience: z.enum(EXPERIENCE),
  equipment: z.enum(EQUIPMENT),
  focus: z.enum(TRAINING_FOCUS),
  sessionMinutes: z.number().int().min(20).max(150),
});
export type TrainingPrefs = z.output<typeof trainingPrefsSchema>;

export type SplitDay = { key: string; name: string; focus: DayFocus; muscles: readonly Muscle[] };

export type Split = {
  id: string;
  name: string;
  short: string;
  /** Training days a week the split is built for. */
  days: number;
  /** Times each major muscle is trained a week. */
  frequency: number;
  rationale: string;
  structure: string;
  rotation: readonly SplitDay[];
  /** 0-1 fit for each experience level, goal and setup. Used by the ranking, explained by `why`. */
  fit: { experience: Record<Experience, number>; focus: Record<TrainingFocus, number>; equipment: Record<Equipment, number> };
  /** Typical session length in minutes at moderate volume. */
  typicalMinutes: number;
};

const day = (key: string, name: string, focus: DayFocus, muscles: Muscle[]): SplitDay => ({ key, name, focus, muscles });

const UPPER: Muscle[] = ["chest", "back", "shoulders", "biceps", "triceps"];
const LOWER: Muscle[] = ["quads", "hamstrings", "glutes", "calves", "core"];
const ALL: Muscle[] = [...UPPER, ...LOWER];
const PUSH: Muscle[] = ["chest", "shoulders", "triceps"];
const PULL: Muscle[] = ["back", "biceps", "core"];

export const SPLITS: readonly Split[] = [
  {
    id: "full_body",
    name: "Full body",
    short: "3 days · every muscle each session",
    days: 3,
    frequency: 3,
    rationale: "The most practice per lift per week, so beginners learn the movements and add load fastest. Missing a day costs little because every session covers everything.",
    structure: "Alternate A and B sessions on non-consecutive days (Mon/Wed/Fri), each with a squat or hinge, a push, a pull and core.",
    rotation: [day("A", "Full body A", "full_a", ALL), day("B", "Full body B", "full_b", ALL)],
    fit: { experience: { beginner: 1, intermediate: 0.7, advanced: 0.4 }, focus: { muscle: 0.7, strength: 0.9, fat_loss: 1, general: 1 }, equipment: { full_gym: 1, dumbbells: 1, bodyweight: 1 } },
    typicalMinutes: 60,
  },
  {
    id: "upper_lower",
    name: "Upper / lower",
    short: "4 days · each muscle twice a week",
    days: 4,
    frequency: 2,
    rationale: "Hits every muscle twice a week with room for 10-20 weekly sets, which the hypertrophy research favours. Sessions stay shorter than full body and recovery is easy to manage.",
    structure: "Upper, lower, rest, upper, lower, rest, rest. Heavier compounds first, accessories after.",
    rotation: [day("U1", "Upper 1", "upper", UPPER), day("L1", "Lower 1", "lower", LOWER), day("U2", "Upper 2", "upper", UPPER), day("L2", "Lower 2", "lower", LOWER)],
    fit: { experience: { beginner: 0.8, intermediate: 1, advanced: 0.8 }, focus: { muscle: 0.9, strength: 0.9, fat_loss: 0.9, general: 0.9 }, equipment: { full_gym: 1, dumbbells: 0.95, bodyweight: 0.8 } },
    typicalMinutes: 60,
  },
  {
    id: "ppl",
    name: "Push / pull / legs",
    short: "6 days · each muscle twice a week",
    days: 6,
    frequency: 2,
    rationale: "Groups muscles that work together, so each session goes deep on a few areas with high weekly volume. Best for size when you can train six days and recover well.",
    structure: "Push, pull, legs, push, pull, legs, rest. Chest/shoulders/triceps, back/biceps, then legs.",
    rotation: [day("P1", "Push", "push", PUSH), day("PL1", "Pull", "pull", PULL), day("L1", "Legs", "legs", LOWER), day("P2", "Push 2", "push", PUSH), day("PL2", "Pull 2", "pull", PULL), day("L2", "Legs 2", "legs", LOWER)],
    fit: { experience: { beginner: 0.4, intermediate: 0.9, advanced: 1 }, focus: { muscle: 1, strength: 0.6, fat_loss: 0.7, general: 0.6 }, equipment: { full_gym: 1, dumbbells: 0.85, bodyweight: 0.6 } },
    typicalMinutes: 65,
  },
  {
    id: "ppl_ul",
    name: "PPL + upper/lower",
    short: "5 days · hybrid, about twice a week",
    days: 5,
    frequency: 2,
    rationale: "Push/pull/legs once, then upper and lower, so every muscle still gets two hits in five days. A good bridge for intermediates who can't commit to six.",
    structure: "Push, pull, legs, rest, upper, lower, rest.",
    rotation: [day("P", "Push", "push", PUSH), day("PL", "Pull", "pull", PULL), day("L", "Legs", "legs", LOWER), day("U", "Upper", "upper", UPPER), day("LO", "Lower", "lower", LOWER)],
    fit: { experience: { beginner: 0.5, intermediate: 1, advanced: 0.9 }, focus: { muscle: 0.95, strength: 0.7, fat_loss: 0.8, general: 0.7 }, equipment: { full_gym: 1, dumbbells: 0.85, bodyweight: 0.65 } },
    typicalMinutes: 60,
  },
  {
    id: "phul",
    name: "PHUL",
    short: "4 days · power + hypertrophy upper/lower",
    days: 4,
    frequency: 2,
    rationale: "Power Hypertrophy Upper Lower: one heavy 3-5 rep day and one 8-12 rep day per half of the body. Builds strength and size together, which suits people who want both.",
    structure: "Power upper, power lower, rest, hypertrophy upper, hypertrophy lower, rest, rest.",
    rotation: [day("PU", "Power upper", "power_upper", UPPER), day("PLo", "Power lower", "power_lower", LOWER), day("HU", "Hypertrophy upper", "hyper_upper", UPPER), day("HL", "Hypertrophy lower", "hyper_lower", LOWER)],
    fit: { experience: { beginner: 0.4, intermediate: 1, advanced: 0.9 }, focus: { muscle: 0.85, strength: 1, fat_loss: 0.6, general: 0.6 }, equipment: { full_gym: 1, dumbbells: 0.6, bodyweight: 0.3 } },
    typicalMinutes: 70,
  },
  {
    id: "arnold",
    name: "Arnold split",
    short: "6 days · chest+back, shoulders+arms, legs",
    days: 6,
    frequency: 2,
    rationale: "Pairs opposing muscles (chest with back) for supersets and gives arms and shoulders their own day. High volume for advanced lifters chasing size who recover well.",
    structure: "Chest+back, shoulders+arms, legs, repeat, rest.",
    rotation: [day("CB1", "Chest + back", "chest_back", ["chest", "back", "core"]), day("SA1", "Shoulders + arms", "shoulders_arms", ["shoulders", "biceps", "triceps"]), day("L1", "Legs", "legs", LOWER), day("CB2", "Chest + back 2", "chest_back", ["chest", "back", "core"]), day("SA2", "Shoulders + arms 2", "shoulders_arms", ["shoulders", "biceps", "triceps"]), day("L2", "Legs 2", "legs", LOWER)],
    fit: { experience: { beginner: 0.2, intermediate: 0.7, advanced: 1 }, focus: { muscle: 1, strength: 0.5, fat_loss: 0.6, general: 0.4 }, equipment: { full_gym: 1, dumbbells: 0.7, bodyweight: 0.4 } },
    typicalMinutes: 75,
  },
  {
    id: "body_part",
    name: "Body-part split",
    short: "5 days · one area per day",
    days: 5,
    frequency: 1,
    rationale: "Each muscle once a week with lots of sets in one session. Popular, but once-a-week frequency is weaker for natural lifters, so it ranks lower unless you prefer long focused sessions.",
    structure: "Chest, back, shoulders, legs, arms, rest, rest.",
    rotation: [day("C", "Chest", "chest", ["chest", "triceps"]), day("B", "Back", "back", ["back", "biceps"]), day("S", "Shoulders", "shoulders", ["shoulders", "core"]), day("L", "Legs", "legs", LOWER), day("A", "Arms", "arms", ["biceps", "triceps"])],
    fit: { experience: { beginner: 0.3, intermediate: 0.6, advanced: 0.7 }, focus: { muscle: 0.7, strength: 0.4, fat_loss: 0.5, general: 0.5 }, equipment: { full_gym: 1, dumbbells: 0.7, bodyweight: 0.3 } },
    typicalMinutes: 70,
  },
];

export const splitById = (id: string): Split | undefined => SPLITS.find((s) => s.id === id);

/** Monday-first weekday patterns for N training days, spreading rest days out. 1 = train, 0 = rest. */
const PATTERNS: Record<number, readonly number[]> = {
  1: [1, 0, 0, 0, 0, 0, 0],
  2: [1, 0, 0, 1, 0, 0, 0],
  3: [1, 0, 1, 0, 1, 0, 0],
  4: [1, 1, 0, 1, 1, 0, 0],
  5: [1, 1, 1, 0, 1, 1, 0],
  6: [1, 1, 1, 1, 1, 1, 0],
  7: [1, 1, 1, 1, 1, 1, 1],
};

/** Places a rotation on the week, Monday first: day keys on training days, null on rest days. */
export function weekSchedule(rotation: readonly Pick<SplitDay, "key">[], daysPerWeek: number): (string | null)[] {
  const n = Math.max(1, Math.min(7, daysPerWeek));
  let i = 0;
  return PATTERNS[n]!.map((train) => (train ? rotation[i++ % rotation.length]!.key : null));
}
