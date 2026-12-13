import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Adapters } from "@/ai/router";
import { routerConfig } from "@/ai/router-config";
import { createRepositories, type Repositories } from "@/data/repositories";
import { ok } from "@/domain/result";
import { testDb } from "@/test/db";
import { catalogFor, meal, profile, target, USER, weight } from "@/test/fixtures";
import { createApi, type Api } from "./api";
import { assistFood, assistWorkout, type AssistDeps } from "./assist";

const egg = { name: "Egg", fdcQuery: "egg whole fried", quantity: 2, unit: "piece", grams: 92, confidence: 0.9 };
const one = (reply: unknown): Adapters => ({ openai: { generate: async () => reply }, anthropic: { generate: async () => reply } });
const deps = (reply: unknown, foods: AssistDeps["foods"] = null): AssistDeps => ({ adapters: one(reply), config: routerConfig, foods });

describe("assistFood", () => {
  it("scales database nutrients to the model's grams", async () => {
    const foods = vi.fn(async () => ({ refId: "fdc:2", description: "Egg, fried", per100g: { kcal: 196, proteinG: 13.6, carbsG: 0.8, fatG: 14.8 } }));
    const r = await assistFood("2 fried eggs", deps({ items: [egg] }, foods));
    expect(foods).toHaveBeenCalledWith("egg whole fried");
    expect(r).toEqual(ok({
      items: [{ name: "Egg", quantity: 2, unit: "piece", grams: 92, confidence: 0.9, nutrients: { kcal: 180, proteinG: 12.5, carbsG: 0.7, fatG: 13.6 }, foodRefId: "fdc:2", matchedName: "Egg, fried", per100g: { kcal: 196, proteinG: 13.6, carbsG: 0.8, fatG: 14.8 } }],
      needsConfirmation: false,
      model: "gpt-5-mini",
    }));
  });

  it("never fills nutrients from the model: no database or a failed lookup leaves them empty and asks to confirm", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const noDb = await assistFood("2 eggs", deps({ items: [egg] }));
    expect(noDb.ok && noDb.value).toMatchObject({ items: [{ nutrients: null }], needsConfirmation: true });
    const down = await assistFood("2 eggs", deps({ items: [egg] }, async () => { throw new Error("timeout"); }));
    expect(down.ok && down.value).toMatchObject({ items: [{ nutrients: null }], needsConfirmation: true });
  });

  it("sends the database values so the form can rescale", async () => {
    const per100g = { kcal: 196, proteinG: 13.6, carbsG: 0.8, fatG: 14.8 };
    const r = await assistFood("eggs", deps({ items: [egg] }, async () => ({ refId: "fdc:2", description: "Egg", per100g })));
    expect(r.ok && r.value.items[0]!.per100g).toEqual(per100g);
  });

  it("passes model failures through as ai_unavailable", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await assistFood("eggs", deps({ items: [] }))).toMatchObject({ ok: false, error: { code: "ai_unavailable" } });
  });
});

describe("assistWorkout", () => {
  const catalog = catalogFor([["Bench press", "strength"], ["Incline bench press", "strength"], ["Easy run", "cardio"], ["Жим лёжа", "strength"]]);
  it("matches exact and unique partial names, and reports ambiguous or unknown ones", async () => {
    const reply = { exercises: [
      { name: "bench press", sets: [{ reps: 8 }] },
      { name: "run", sets: [{ durationSec: 600 }] },
      { name: "press", sets: [{ reps: 5 }] },
      { name: "Rowing", sets: [{ durationSec: 300 }] },
      { name: "Crunch", sets: [{ reps: 20 }] },
      { name: "жим лёжа", sets: [{ reps: 5 }] },
      { name: "!!", sets: [{ reps: 1 }] },
    ], confidence: 0.95 };
    const generate = vi.fn(async (_req: { input: unknown }) => reply);
    const r = await assistWorkout("bench, run, press, rowing", catalog, { adapters: { anthropic: { generate } }, config: routerConfig, foods: null });
    expect(generate.mock.calls[0]![0]).toMatchObject({ input: { exerciseNames: ["Bench press", "Incline bench press", "Easy run", "Жим лёжа"] } });
    expect(r.ok && r.value).toEqual({
      exercises: [
        { exerciseId: catalog[0]!.id, exerciseKind: "strength", sets: [{ reps: 8 }] },
        { exerciseId: catalog[2]!.id, exerciseKind: "cardio", sets: [{ durationSec: 600 }] },
        { exerciseId: catalog[3]!.id, exerciseKind: "strength", sets: [{ reps: 5 }] },
      ],
      unmatched: ["press", "Rowing", "Crunch", "!!"],
      needsConfirmation: true,
      model: "claude-haiku-5-5",
    });
  });
});

describe("assistant endpoints", () => {
  const NOW = new Date("2026-12-12T06:00:00Z");
  let repos: Repositories;
  const generate = vi.fn();
  let api: Api;
  beforeEach(async () => {
    repos = createRepositories(await testDb());
    generate.mockReset();
    api = createApi({ repos, authenticate: async () => ok(USER), now: () => NOW, assist: { adapters: { anthropic: { generate }, openai: { generate } }, config: routerConfig, foods: null } });
  });
  const post = async (task: string, body: unknown, on = api) => {
    const res = await on.assist(new Request(`http://test/api/v1/assist/${task}`, { method: "POST", body: JSON.stringify(body) }), task);
    return { status: res.status, body: await res.json() };
  };

  it("coaches from the user's own logged numbers, in their units", async () => {
    await repos.profile.create(USER, profile({ unitSystem: "imperial" }) as never);
    await repos.targets.create(USER, target() as never);
    await repos.meals.create(USER, meal() as never);
    await repos.weights.create(USER, weight("2026-12-06", 80) as never);
    await repos.weights.create(USER, weight("2026-12-12", 79) as never);
    generate.mockResolvedValueOnce({ message: "You've had 300 kcal of your 2200 kcal target.", citedFactIds: ["kcal_today", "kcal_target"] });
    const res = await post("coach", { localDate: "2026-12-12", question: "How am I doing?" });
    expect(res).toMatchObject({ status: 200, body: { data: { model: "claude-sonnet-5-5", facts: [{ id: "kcal_today", value: 300 }, { id: "kcal_target", value: 2200 }] } } });
    const { input } = generate.mock.calls[0]![0];
    expect(input.question).toBe("How am I doing?");
    expect(input.facts).toContainEqual({ id: "weight_today", label: "Weigh-in today", value: 174.2, unit: "lb" });
    expect(input.facts).toContainEqual(expect.objectContaining({ id: "days_logged_7d", value: 1 }));
  });

  it("answers 503 when every coaching reply quotes numbers that aren't in the data", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    generate.mockResolvedValue({ message: "Eat 180 g of protein.", citedFactIds: ["meals_logged_today"] });
    expect(await post("coach", { localDate: "2026-12-12" })).toMatchObject({ status: 503, body: { error: { code: "ai_unavailable", retryable: true } } });
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("validates the body before calling a model, and uses the user's catalog for workouts", async () => {
    expect(await post("food", { text: "" })).toMatchObject({ status: 400, body: { error: { code: "validation" } } });
    expect(await post("coach", { localDate: "12/12/2026" })).toMatchObject({ status: 400 });
    generate.mockResolvedValueOnce({ exercises: [{ name: "Squat", sets: [{ reps: 5 }] }], confidence: 0.9 });
    expect(await post("workout", { text: "squat 1x5" })).toMatchObject({ status: 200, body: { data: { exercises: [], unmatched: ["Squat"] } } });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("limits each user to 60 assistant calls an hour", async () => {
    generate.mockResolvedValue({ items: [egg] });
    for (let i = 0; i < 60; i++) expect((await post("food", { text: "eggs" })).status).toBe(200);
    expect(await post("food", { text: "eggs" })).toMatchObject({ status: 429, body: { error: { code: "rate_limited", retryable: true } } });
  });

  it("answers 404 for an unknown task", async () => {
    expect(await post("dance", {})).toMatchObject({ status: 404, body: { error: { code: "not_found" } } });
  });

  it("with no model keys: reports every task off, answers 503 not-retryable at once, and never uses the hourly budget", async () => {
    const bare = createApi({ repos, authenticate: async () => ok(USER), now: () => NOW });
    const status = await bare.assistStatus(new Request("http://test/api/v1/assist"));
    expect(await status.json()).toEqual({ data: { food: false, workout: false, coach: false } });
    for (let i = 0; i < 61; i++) {
      expect(await post("food", { text: "eggs" }, bare)).toMatchObject({ status: 503, body: { error: { code: "ai_unavailable", retryable: false } } });
    }
  });

  it("reports a task on when any of its routes has a key", async () => {
    const onlyGoogle = createApi({ repos, authenticate: async () => ok(USER), now: () => NOW, assist: { adapters: { google: { generate } }, config: routerConfig, foods: null } });
    const res = await onlyGoogle.assistStatus(new Request("http://test/api/v1/assist"));
    expect(await res.json()).toEqual({ data: { food: false, workout: true, coach: false } });
  });
});
