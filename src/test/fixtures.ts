/** Test-only helpers: ids and valid sample entities. */
import { newId } from "@/domain/ids";
import { exerciseInput } from "@/domain/workout";

/** UUID v7, the same generator the app uses. */
export const uuid7 = newId;

export const USER = "0190f0a0-0000-7000-8000-000000000001";
export const OTHER_USER = "0190f0a0-0000-7000-8000-000000000002";

export const profile = (over: Record<string, unknown> = {}) => ({
  id: uuid7(),
  displayName: "Adhi",
  birthDate: "1995-06-15",
  sexForEnergyCalc: "male",
  heightCm: 178,
  timezone: "Asia/Kolkata",
  unitSystem: "metric",
  activityLevel: "moderate",
  goal: "lose",
  goalRateKgPerWeek: -0.5,
  ...over,
});

export const target = (over: Record<string, unknown> = {}) => ({
  id: uuid7(),
  effectiveFrom: "2026-01-01",
  kcal: 2200,
  proteinG: 150,
  carbsG: 230,
  fatG: 75,
  mode: "manual",
  ...over,
});

export const meal = (over: Record<string, unknown> = {}) => ({
  id: uuid7(),
  occurredAt: "2026-12-12T03:00:00Z",
  localDate: "2026-12-12",
  mealType: "breakfast",
  items: [{ name: "Oats", quantity: 80, unit: "g", grams: 80, kcal: 300, proteinG: 10.5, carbsG: 54, fatG: 5.5 }],
  ...over,
});

export const workout = (exerciseId: string, over: Record<string, unknown> = {}) => ({
  id: uuid7(),
  occurredAt: "2026-12-12T12:00:00Z",
  localDate: "2026-12-12",
  status: "completed",
  exercises: [
    { exerciseId, exerciseKind: "strength", sets: [
      { reps: 10, weightKg: 40, isWarmup: true },
      { reps: 8, weightKg: 60 },
      { reps: 8, weightKg: 60 },
    ] },
  ],
  ...over,
});

export const weight = (localDate: string, weightKg: number, over: Record<string, unknown> = {}) => ({
  id: uuid7(),
  occurredAt: `${localDate}T01:30:00Z`,
  localDate,
  weightKg,
  ...over,
});

export const habit = (over: Record<string, unknown> = {}) => ({
  id: uuid7(),
  name: "Water",
  kind: "count",
  target: 8,
  unit: "glasses",
  schedule: { type: "daily" },
  ...over,
});

/** Stored exercises from [name, kind] pairs, as the assistant sees the user's catalog. */
export const catalogFor = (entries: [string, "strength" | "cardio" | "mobility"][]) =>
  entries.map(([name, kind]) => ({ ...exerciseInput.parse({ id: uuid7(), name, kind }), userId: USER, version: 1, createdAt: "", updatedAt: "", deletedAt: null }));
