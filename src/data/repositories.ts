import { ENTITIES, type EntityName, type EntityValue } from "@/domain/entities";
import { createRepository, type Database, type Repository } from "./repository";
import * as t from "./tables";

export type Repositories = { [E in EntityName]: Repository<EntityValue<E>> };

const byDate = (v: { localDate: string }) => v.localDate;

export function createRepositories(db: Database): Repositories {
  return {
    profile: createRepository(db, t.profiles, ENTITIES.profile.schema),
    targets: createRepository(db, t.targets, ENTITIES.targets.schema, { localDate: (v) => v.effectiveFrom }),
    exercises: createRepository(db, t.exercises, ENTITIES.exercises.schema),
    habits: createRepository(db, t.habits, ENTITIES.habits.schema),
    foods: createRepository(db, t.customFoods, ENTITIES.foods.schema),
    plans: createRepository(db, t.trainingPlans, ENTITIES.plans.schema),
    workouts: createRepository(db, t.workouts, ENTITIES.workouts.schema, { localDate: byDate }),
    meals: createRepository(db, t.meals, ENTITIES.meals.schema, { localDate: byDate }),
    weights: createRepository(db, t.weights, ENTITIES.weights.schema, { localDate: byDate }),
    habitLogs: createRepository(db, t.habitLogs, ENTITIES.habitLogs.schema, { localDate: byDate, parentId: (v) => v.habitId }),
  };
}
