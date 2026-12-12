/** Test-only helpers: ids and valid sample entities. */
import { randomBytes } from "node:crypto";

let counter = 0;

/** UUID v7 with a monotonic timestamp so ids sort in creation order. */
export function uuid7(): string {
  const ms = BigInt(Date.now() + counter++);
  const b = randomBytes(16);
  for (let i = 0; i < 6; i++) b[i] = Number((ms >> BigInt(8 * (5 - i))) & 0xffn);
  b[6] = (b[6]! & 0x0f) | 0x70;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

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
