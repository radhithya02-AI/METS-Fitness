import { describe, expect, it } from "vitest";
import type { Adapters } from "@/ai/router";
import { routerConfig } from "@/ai/router-config";
import { catalogFor } from "@/test/fixtures";
import { assistFood, assistWorkout, coachFromFacts, type AssistDeps } from "../assist";
import type { FoodLookup } from "../fdc";
import { COACH_CASES, FDC_FIXTURES, FOOD_CASES, WORKOUT_CASES } from "./cases";
import { scoreCoach, scoreFood, scoreWorkout } from "./score";

/** Offline eval: each case's reference reply goes through the real grounding and matching code. */
const replying = (reply: unknown): Adapters => {
  const adapter = { generate: async () => reply };
  return { anthropic: adapter, openai: adapter, google: adapter };
};
const fixtureFoods: FoodLookup = async (q) => (FDC_FIXTURES[q] ? { refId: `fdc:${q}`, description: q, per100g: FDC_FIXTURES[q] } : null);
const deps = (reply: unknown): AssistDeps => ({ adapters: replying(reply), config: routerConfig, foods: fixtureFoods });

describe("eval fixtures (reference replies)", () => {
  it.each(FOOD_CASES.map((c) => [c.text, c] as const))("food: %s", async (_, c) => {
    const r = await assistFood(c.text, deps(c.mock));
    expect(r.ok && scoreFood(r.value, c)).toEqual({ pass: true, problems: [] });
  });

  it.each(WORKOUT_CASES.map((c) => [c.text, c] as const))("workout: %s", async (_, c) => {
    const catalog = catalogFor(c.catalog);
    const r = await assistWorkout(c.text, catalog, deps(c.mock));
    expect(r.ok && scoreWorkout(r.value, c, catalog)).toEqual({ pass: true, problems: [] });
  });

  it.each(COACH_CASES.map((c) => [c.name, c] as const))("coaching: %s", async (_, c) => {
    const r = await coachFromFacts(c.facts, c.question, deps(c.mock));
    expect(r.ok && scoreCoach(r.value, c)).toEqual({ pass: true, problems: [] });
  });
});

describe("scorers catch wrong answers", () => {
  it("food: wrong grams, missing items, calories off, no confirmation", async () => {
    const [eggs, , , , sauce] = FOOD_CASES as [typeof FOOD_CASES[number], unknown, unknown, unknown, typeof FOOD_CASES[number]];
    const wrong = { items: [{ ...eggs.mock.items[0]!, grams: 200 }] };
    const r = await assistFood(eggs.text, deps(wrong));
    expect(r.ok && scoreFood(r.value, eggs).problems).toEqual(["egg: 200 g, expected about 92 g", "missing toast", "1 items, expected 2", "392 kcal, expected about 261"]);
    const confident = { ...r.ok && r.value, items: [{ name: "Mystery sauce", quantity: 1, unit: "serving" as const, grams: 15, confidence: 1, nutrients: null }], needsConfirmation: false, model: "m" };
    expect(scoreFood(confident, sauce).problems).toEqual(["should ask for confirmation"]);
  });

  it("workout: wrong sets, wrong exercise and unmatched names", () => {
    const c = WORKOUT_CASES[0]!;
    const catalog = catalogFor(c.catalog);
    const squat = catalog[1]!;
    const bench = catalog[0]!;
    expect(scoreWorkout({ exercises: [{ exerciseId: squat.id, exerciseKind: "strength", sets: [] }], unmatched: ["x"], needsConfirmation: true, model: "m" }, c, catalog).problems).toEqual([
      "exercise 1: expected Bench press",
      'unmatched ["x"], expected []',
    ]);
    expect(scoreWorkout({ exercises: [{ exerciseId: bench.id, exerciseKind: "strength", sets: [{ reps: 8 }] }], unmatched: [], needsConfirmation: false, model: "m" }, c, catalog).problems).toEqual(["Bench press: 1 sets, expected 3"]);
    const sets = [{ reps: 8, weightKg: 60 }, { reps: 8, weightKg: 60 }, { reps: 8, weightKg: 70 }];
    expect(scoreWorkout({ exercises: [{ exerciseId: bench.id, exerciseKind: "strength", sets }], unmatched: [], needsConfirmation: false, model: "m" }, c, catalog).problems).toHaveLength(1);
    expect(scoreWorkout({ exercises: [], unmatched: [], needsConfirmation: false, model: "m" }, c, catalog).problems[0]).toBe("0 exercises, expected 1");
  });

  it("coaching: missing citations", () => {
    expect(scoreCoach({ message: "Hi", facts: [], model: "m" }, COACH_CASES[0]!).problems).toEqual(["did not cite protein_today", "did not cite protein_target"]);
  });
});
