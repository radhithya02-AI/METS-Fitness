import { z } from "zod";
import { serverFieldsSchema, type ServerFields } from "./base";
import { habitInput, habitLogInput } from "./habit";
import { mealEntryInput } from "./meal";
import { customFoodInput } from "./nutrition/custom-food";
import { nutritionTargetInput, userProfileInput } from "./profile";
import { weightLogInput } from "./weight";
import { trainingPlanInput } from "./training/plan";
import { exerciseInput, workoutSessionInput } from "./workout";

/**
 * The one registry of stored entities. `dated` entities are logs: they carry a localDate that
 * the back-dating guard checks and that list queries filter on.
 */
export const ENTITIES = {
  profile: { schema: userProfileInput, dated: false },
  targets: { schema: nutritionTargetInput, dated: false },
  exercises: { schema: exerciseInput, dated: false },
  habits: { schema: habitInput, dated: false },
  foods: { schema: customFoodInput, dated: false },
  plans: { schema: trainingPlanInput, dated: false },
  workouts: { schema: workoutSessionInput, dated: true },
  meals: { schema: mealEntryInput, dated: true },
  weights: { schema: weightLogInput, dated: true },
  habitLogs: { schema: habitLogInput, dated: true },
} as const satisfies Record<string, { schema: z.ZodType<{ id: string }>; dated: boolean }>;

export type EntityName = keyof typeof ENTITIES;
export type EntityValue<E extends EntityName> = z.output<(typeof ENTITIES)[E]["schema"]>;

export const isEntityName = (name: string): name is EntityName => Object.hasOwn(ENTITIES, name);

/** An entity as the API returns it: the entity plus server-owned fields (version, timestamps). */
export type Stored<E extends EntityName> = EntityValue<E> & ServerFields;
export const storedSchema = <E extends EntityName>(entity: E) =>
  z.intersection(ENTITIES[entity].schema, serverFieldsSchema) as unknown as z.ZodType<Stored<E>>;
