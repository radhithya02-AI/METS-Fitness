import type { Fact, Nutrients } from "@/domain/assist";

/**
 * Compact eval set for the three assistant tasks. Each case has the input, the expected answer, and
 * `mock`: what a correct model reply looks like, used by the offline tests. The live eval
 * (`npm run eval`) sends the same inputs to the real models and scores their replies instead.
 *
 * Food answers are hand-labelled portion weights. Nutrients come from `FDC_FIXTURES`, approximate
 * USDA SR Legacy per-100 g values used only offline; the live eval looks them up in FoodData Central.
 */

export const FDC_FIXTURES: Record<string, Nutrients> = {
  "egg whole fried": { kcal: 196, proteinG: 13.6, carbsG: 0.8, fatG: 14.8 },
  "bread whole wheat": { kcal: 252, proteinG: 12.4, carbsG: 42.7, fatG: 3.5, fiberG: 6 },
  "chicken breast roasted": { kcal: 165, proteinG: 31, carbsG: 0, fatG: 3.6 },
  "rice white cooked": { kcal: 130, proteinG: 2.7, carbsG: 28.2, fatG: 0.3, fiberG: 0.4 },
  "oats rolled dry": { kcal: 379, proteinG: 13.2, carbsG: 67.7, fatG: 6.5, fiberG: 10.1 },
  "milk whole": { kcal: 61, proteinG: 3.2, carbsG: 4.8, fatG: 3.3 },
  "banana raw": { kcal: 89, proteinG: 1.1, carbsG: 22.8, fatG: 0.3, fiberG: 2.6 },
  "yogurt greek plain nonfat": { kcal: 59, proteinG: 10.2, carbsG: 3.6, fatG: 0.4 },
  "almonds raw": { kcal: 579, proteinG: 21.2, carbsG: 21.6, fatG: 49.9, fiberG: 12.5 },
};

type FoodItemMock = { name: string; fdcQuery: string; quantity: number; unit: "g" | "ml" | "serving" | "piece"; grams: number; confidence: number };

export type FoodCase = {
  text: string;
  /** Each expected food: a word its name must contain, and its weight in grams. */
  expect: { items: { name: string; grams: number }[]; kcal: number | null; needsConfirmation?: boolean };
  mock: { items: FoodItemMock[] };
};

const item = (name: string, fdcQuery: string, quantity: number, unit: FoodItemMock["unit"], grams: number, confidence = 0.85): FoodItemMock => ({ name, fdcQuery, quantity, unit, grams, confidence });

export const FOOD_CASES: FoodCase[] = [
  {
    text: "2 fried eggs and a slice of whole wheat toast",
    expect: { items: [{ name: "egg", grams: 92 }, { name: "toast", grams: 32 }], kcal: 261 },
    mock: { items: [item("Fried egg", "egg whole fried", 2, "piece", 92), item("Whole wheat toast", "bread whole wheat", 1, "piece", 32)] },
  },
  {
    text: "150g chicken breast with a cup of rice",
    expect: { items: [{ name: "chicken", grams: 150 }, { name: "rice", grams: 158 }], kcal: 453 },
    mock: { items: [item("Chicken breast", "chicken breast roasted", 150, "g", 150, 0.95), item("White rice", "rice white cooked", 1, "serving", 158, 0.75)] },
  },
  {
    text: "50g oats with 200ml whole milk and a banana",
    expect: { items: [{ name: "oat", grams: 50 }, { name: "milk", grams: 206 }, { name: "banana", grams: 118 }], kcal: 421 },
    mock: { items: [item("Rolled oats", "oats rolled dry", 50, "g", 50, 0.95), item("Whole milk", "milk whole", 200, "ml", 206, 0.9), item("Banana", "banana raw", 1, "piece", 118)] },
  },
  {
    text: "170g greek yogurt and a handful of almonds",
    expect: { items: [{ name: "yogurt", grams: 170 }, { name: "almond", grams: 28 }], kcal: 262 },
    mock: { items: [item("Greek yogurt", "yogurt greek plain nonfat", 170, "g", 170, 0.9), item("Almonds", "almonds raw", 1, "serving", 28, 0.7)] },
  },
  {
    text: "a spoon of grandma's mystery sauce",
    expect: { items: [{ name: "sauce", grams: 15 }], kcal: null, needsConfirmation: true },
    mock: { items: [item("Mystery sauce", "sauce homemade", 1, "serving", 15, 0.3)] },
  },
];

type ParsedSet = { reps?: number; weightKg?: number; durationSec?: number; distanceM?: number };

export type WorkoutCase = {
  text: string;
  /** The user's catalog: [name, kind]. */
  catalog: [string, "strength" | "cardio" | "mobility"][];
  expect: { exercises: { catalogName: string; sets: ParsedSet[] }[]; unmatched: string[] };
  mock: { exercises: { name: string; sets: ParsedSet[] }[]; confidence: number };
};

const sets = (n: number, s: ParsedSet) => Array.from({ length: n }, () => ({ ...s }));

export const WORKOUT_CASES: WorkoutCase[] = [
  {
    text: "bench 3x8 at 60kg",
    catalog: [["Bench press", "strength"], ["Back squat", "strength"]],
    expect: { exercises: [{ catalogName: "Bench press", sets: sets(3, { reps: 8, weightKg: 60 }) }], unmatched: [] },
    mock: { exercises: [{ name: "Bench press", sets: sets(3, { reps: 8, weightKg: 60 }) }], confidence: 0.95 },
  },
  {
    text: "squats 5x5 @ 225 lb",
    catalog: [["Back squat", "strength"], ["Deadlift", "strength"]],
    expect: { exercises: [{ catalogName: "Back squat", sets: sets(5, { reps: 5, weightKg: 102.06 }) }], unmatched: [] },
    mock: { exercises: [{ name: "Back squat", sets: sets(5, { reps: 5, weightKg: 102.06 }) }], confidence: 0.9 },
  },
  {
    text: "20 min run, 3.5 km",
    catalog: [["Easy run", "cardio"], ["Bench press", "strength"]],
    expect: { exercises: [{ catalogName: "Easy run", sets: [{ durationSec: 1200, distanceM: 3500 }] }], unmatched: [] },
    mock: { exercises: [{ name: "Run", sets: [{ durationSec: 1200, distanceM: 3500 }] }], confidence: 0.9 },
  },
  {
    text: "pull-ups 3 sets of 10, 8, 6",
    catalog: [["Pull-up", "strength"], ["Push-up", "strength"]],
    expect: { exercises: [{ catalogName: "Pull-up", sets: [{ reps: 10 }, { reps: 8 }, { reps: 6 }] }], unmatched: [] },
    mock: { exercises: [{ name: "Pull-ups", sets: [{ reps: 10 }, { reps: 8 }, { reps: 6 }] }], confidence: 0.9 },
  },
  {
    text: "deadlift 1x5 at 140, then 10 min stretching",
    catalog: [["Deadlift", "strength"]],
    expect: { exercises: [{ catalogName: "Deadlift", sets: [{ reps: 5, weightKg: 140 }] }], unmatched: ["stretching"] },
    mock: { exercises: [{ name: "Deadlift", sets: [{ reps: 5, weightKg: 140 }] }, { name: "Stretching", sets: [{ durationSec: 600 }] }], confidence: 0.85 },
  },
];

export type CoachCase = {
  name: string;
  facts: Fact[];
  question?: string;
  /** Fact ids a good reply must cite. */
  mustCite: string[];
  mock: { message: string; citedFactIds: string[] };
};

const f = (id: string, label: string, value: number, unit: string): Fact => ({ id, label, value, unit });

export const COACH_CASES: CoachCase[] = [
  {
    name: "protein question",
    facts: [f("protein_today", "Protein eaten today", 92, "g"), f("protein_target", "Daily protein target", 150, "g"), f("kcal_today", "Calories eaten today", 1480, "kcal")],
    question: "How's my protein?",
    mustCite: ["protein_today", "protein_target"],
    mock: { message: "You're at 92 g of your 150 g protein target. A protein-rich dinner, like chicken or Greek yogurt, would close most of the gap.", citedFactIds: ["protein_today", "protein_target"] },
  },
  {
    name: "nothing logged yet",
    facts: [f("meals_logged_today", "Meals logged today", 0, "meals"), f("kcal_target", "Daily calorie target", 2200, "kcal")],
    mustCite: ["meals_logged_today"],
    mock: { message: "No meals logged yet today. Log breakfast now so the rest of the day is easy to plan around your 2,200 kcal target.", citedFactIds: ["meals_logged_today", "kcal_target"] },
  },
  {
    name: "weight trend",
    facts: [f("weight_trend", "7-day weight trend", 81.84, "kg"), f("weight_trend_down", "Weight trend lost since 2026-12-06", 0.4, "kg"), f("sessions_7d", "Workouts, last 7 days", 3, "workouts")],
    question: "Am I on track?",
    mustCite: ["weight_trend_down"],
    mock: { message: "Your trend is down 0.4 kg this week to 81.8 kg, with 3 workouts logged. Keep the same routine next week.", citedFactIds: ["weight_trend", "weight_trend_down", "sessions_7d"] },
  },
  {
    name: "imperial units",
    facts: [f("weight_trend", "7-day weight trend", 180.4, "lb"), f("avg_kcal_7d", "Average calories on logged days, last 7 days", 2310, "kcal"), f("kcal_target", "Daily calorie target", 2200, "kcal")],
    mustCite: ["avg_kcal_7d", "kcal_target"],
    mock: { message: "You've averaged 2310 kcal against a 2200 kcal target this week. Trimming one snack a day would bring you in line.", citedFactIds: ["avg_kcal_7d", "kcal_target"] },
  },
];
