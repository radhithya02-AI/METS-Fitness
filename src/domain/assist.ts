import { z } from "zod";
import { idSchema, round } from "./base";
import { FOOD_UNITS } from "./meal";
import { localDateSchema } from "./time";
import { EXERCISE_KINDS } from "./workout";

/**
 * Request and response shapes of the assistant endpoints, shared by the server and the UI.
 * Assistant results are always drafts: the user reviews them in the normal form and saves.
 */

export const assistTextInput = z.object({ text: z.string().trim().min(1).max(500) });
export const coachInput = z.object({ localDate: localDateSchema, question: z.string().trim().max(300).optional() });

/** A number from the user's own data that a coaching reply may quote. */
export const factSchema = z.object({ id: z.string().min(1), label: z.string(), value: z.number(), unit: z.string() });
export type Fact = z.infer<typeof factSchema>;

const nutrients = z.object({ kcal: z.number(), proteinG: z.number(), carbsG: z.number(), fatG: z.number(), fiberG: z.number().optional() });
export type Nutrients = z.infer<typeof nutrients>;

export const foodAssistSchema = z.object({
  items: z.array(
    z.object({
      name: z.string(),
      quantity: z.number(),
      unit: z.enum(FOOD_UNITS),
      grams: z.number(),
      confidence: z.number(),
      /** From the food database, scaled to `grams`. Null when no database match was found. */
      nutrients: nutrients.nullable(),
      /** e.g. "fdc:171287", with the database's description of the matched food. */
      foodRefId: z.string().optional(),
      matchedName: z.string().optional(),
      /** The database values, so the form can rescale nutrients when the user corrects the weight. */
      per100g: nutrients.optional(),
    }),
  ),
  needsConfirmation: z.boolean(),
  model: z.string(),
});
export type FoodAssist = z.infer<typeof foodAssistSchema>;

const parsedSet = z.object({
  reps: z.number().optional(),
  weightKg: z.number().optional(),
  durationSec: z.number().optional(),
  distanceM: z.number().optional(),
});

export const workoutAssistSchema = z.object({
  exercises: z.array(z.object({ exerciseId: idSchema, exerciseKind: z.enum(EXERCISE_KINDS), sets: z.array(parsedSet) })),
  /** Exercises the text mentioned that aren't in the user's catalog yet. */
  unmatched: z.array(z.string()),
  needsConfirmation: z.boolean(),
  model: z.string(),
});
export type WorkoutAssist = z.infer<typeof workoutAssistSchema>;

/** Which assistant tasks this server can run: a task is off when no model key for its routes is set. */
export const assistStatusSchema = z.object({ food: z.boolean(), workout: z.boolean(), coach: z.boolean() });
export type AssistStatus = z.infer<typeof assistStatusSchema>;

export const coachAssistSchema = z.object({ message: z.string(), facts: z.array(factSchema), model: z.string() });
export type CoachAssist = z.infer<typeof coachAssistSchema>;

/** Scales per-100 g values to a portion: whole kcal, macros at 0.1 g. */
export function nutrientsForGrams(per100g: Nutrients, grams: number): Nutrients {
  const f = grams / 100;
  return {
    kcal: Math.round(per100g.kcal * f),
    proteinG: round(per100g.proteinG * f, 1),
    carbsG: round(per100g.carbsG * f, 1),
    fatG: round(per100g.fatG * f, 1),
    ...(per100g.fiberG !== undefined && { fiberG: round(per100g.fiberG * f, 1) }),
  };
}
