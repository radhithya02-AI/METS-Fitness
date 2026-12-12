import { z } from "zod";
import { factSchema, type Fact } from "@/domain/assist";
import { groundingProblems } from "./grounding";

/**
 * Each AI task is a contract: validated input, validated output, and instructions.
 * Models never produce nutrient numbers: food_parse returns foods and grams, and nutrients
 * come from a food database lookup (FoodScribe pattern, see docs/ai-routing.md).
 */

const confidence = z.number().min(0).max(1);
const freeText = z.object({ text: z.string().trim().min(1).max(500) });

const foodParse = {
  input: freeText,
  output: z.object({
    items: z
      .array(z.object({
        name: z.string().min(1).max(120),
        /** Search phrase for the food database, e.g. "rice white cooked". */
        fdcQuery: z.string().min(1).max(120),
        quantity: z.number().positive(),
        unit: z.enum(["g", "ml", "serving", "piece"]),
        grams: z.number().min(0).max(5000),
        confidence,
      }))
      .min(1)
      .max(30),
  }),
  instructions:
    "Split the meal description into individual foods. For each, give the quantity the user stated (or a typical single portion if none), the unit, your best estimate of its weight in grams, a short USDA FoodData Central search phrase that includes how it was prepared (e.g. 'egg whole fried', 'rice white cooked'), and your confidence. Estimate the portion described, not a standard serving. Do not estimate calories or macros.",
  confidence: (o: { items: { confidence: number }[] }) => Math.min(...o.items.map((i) => i.confidence)),
};

const workoutParse = {
  input: freeText.extend({ exerciseNames: z.array(z.string().max(80)).max(300).default([]) }),
  output: z.object({
    exercises: z
      .array(z.object({
        name: z.string().min(1).max(80),
        sets: z.array(z.object({
          reps: z.number().int().min(0).max(100).optional(),
          weightKg: z.number().min(0).max(500).optional(),
          durationSec: z.number().int().min(1).optional(),
          distanceM: z.number().min(0).optional(),
        })).min(1).max(50),
      }))
      .min(1)
      .max(40),
    confidence,
  }),
  instructions:
    "Extract each exercise and its sets from the workout description. Expand shorthand like 3x8 into three sets of 8 reps. Convert pounds to kilograms, minutes to seconds and km or miles to metres. When an exercise matches one of exerciseNames (the user's own list), use that exact name. Leave a field out when the text doesn't state it.",
  confidence: (o: { confidence: number }) => o.confidence,
};


const coaching = {
  input: z.object({ facts: z.array(factSchema).min(1).max(50), question: z.string().max(300).optional() }),
  output: z.object({ message: z.string().min(1).max(600), citedFactIds: z.array(z.string()).min(1) }),
  instructions:
    "You are a supportive fitness coach. Use only the facts provided, and answer the question if there is one. Every number you write must be a fact's value, written as given or rounded to fewer decimals, with its unit; write no other numbers, no ranges and no new targets, except counts from 1 to 3. List the ids of the facts you used. Give one or two specific, practical suggestions in under 80 words. If a fact is missing, suggest logging it instead of guessing. Do not give medical advice.",
  confidence: () => 1,
  /** Rejects any reply that quotes a number not in the facts. */
  check: (o: { message: string; citedFactIds: string[] }, i: { facts: Fact[] }) => groundingProblems(o, i.facts),
};

export const TASKS = { food_parse: foodParse, workout_parse: workoutParse, coaching } as const;
export type TaskName = keyof typeof TASKS;
export type TaskInput<K extends TaskName> = z.input<(typeof TASKS)[K]["input"]>;
export type TaskOutput<K extends TaskName> = z.output<(typeof TASKS)[K]["output"]>;
