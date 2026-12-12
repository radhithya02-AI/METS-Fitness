import { describe, expect, it, vi } from "vitest";
import { groundingProblems } from "./grounding";
import { runTask, type Adapters, type ModelAdapter } from "./router";
import { routerConfig, routerConfigSchema, type RouterConfig } from "./router-config";

const adapter = (fn: ModelAdapter["generate"]): ModelAdapter => ({ generate: vi.fn(fn) });
const config: RouterConfig = {
  ...routerConfig,
  food_parse: { ...routerConfig.food_parse, timeoutMs: 500 },
};

const eggs = { items: [{ name: "egg", fdcQuery: "egg whole raw", quantity: 2, unit: "piece", grams: 100, confidence: 0.9 }] };

describe("runTask", () => {
  it("returns the primary model's validated output", async () => {
    const openai = adapter(async (req) => {
      expect(req.model).toBe("gpt-5-mini");
      expect(req.output.safeParse(eggs).success).toBe(true);
      return eggs;
    });
    const r = await runTask("food_parse", { text: "2 eggs" }, { adapters: { openai }, config });
    expect(r).toEqual({ ok: true, value: { output: eggs, model: "gpt-5-mini", needsConfirmation: false } });
  });

  it.each([
    ["throws", async () => { throw new Error("500"); }],
    ["returns the wrong shape", async () => ({ items: "eggs" })],
    ["times out", () => new Promise(() => {})],
  ])("falls back when the primary %s", async (_, primary) => {
    const adapters: Adapters = { openai: adapter(primary as ModelAdapter["generate"]), anthropic: adapter(async () => eggs) };
    const r = await runTask("food_parse", { text: "2 eggs" }, { adapters, config });
    expect(r.ok && r.value.model).toBe("claude-haiku-5-5");
  });

  it("asks for confirmation below the confidence threshold", async () => {
    const low = { items: [{ ...eggs.items[0], confidence: 0.4 }] };
    const r = await runTask("food_parse", { text: "some eggs" }, { adapters: { openai: adapter(async () => low) }, config });
    expect(r.ok && r.value.needsConfirmation).toBe(true);
  });

  it("rejects invalid input before calling any model", async () => {
    const openai = adapter(async () => eggs);
    const r = await runTask("food_parse", { text: "  " }, { adapters: { openai }, config });
    expect(r).toMatchObject({ ok: false, error: { code: "validation" } });
    expect(openai.generate).not.toHaveBeenCalled();
  });

  it("reports ai_unavailable when no route works", async () => {
    const r = await runTask("workout_parse", { text: "bench 3x8 at 60" }, { adapters: {}, config });
    expect(r).toMatchObject({ ok: false, error: { code: "ai_unavailable", retryable: true } });
  });

  it("parses workouts", async () => {
    const out = { exercises: [{ name: "Bench press", sets: [{ reps: 8, weightKg: 60 }] }], confidence: 0.95 };
    const r = await runTask("workout_parse", { text: "bench 1x8 at 60" }, { adapters: { anthropic: adapter(async () => out) }, config });
    expect(r.ok && r.value.output).toEqual(out);
  });

  it("drops ungrounded coaching and uses the fallback", async () => {
    const facts = [{ id: "kcal", label: "Calories today", value: 1850, unit: "kcal" }];
    const anthropic = adapter(async () => ({ message: "You ate 2400 kcal.", citedFactIds: ["kcal"] }));
    const openai = adapter(async () => ({ message: "You're at 1850 kcal, nicely on track.", citedFactIds: ["kcal"] }));
    const r = await runTask("coaching", { facts }, { adapters: { anthropic, openai }, config });
    expect(r.ok && r.value.model).toBe("gpt-5.5");
  });
});

describe("groundingProblems", () => {
  const facts = [
    { id: "w", label: "Weight trend", value: 81.84, unit: "kg" },
    { id: "p", label: "Protein", value: 142, unit: "g" },
  ];
  it("accepts numbers from facts at the precision used, and small counts", () => {
    expect(groundingProblems({ message: "Trend 81.8 kg (82 rounded), protein 142 g. Try 2 tweaks.", citedFactIds: ["w", "p"] }, facts)).toEqual([]);
  });
  it("reads thousands separators and signs, and allows only counts up to 3 without a fact", () => {
    const kcal = [{ id: "k", label: "Average calories, last 7 days", value: 2310, unit: "kcal" }, { id: "d", label: "Weight trend lost", value: 0.4, unit: "kg" }];
    expect(groundingProblems({ message: "Over the last 7 days you averaged 2,310 kcal and the trend fell 0.4 kg. Try 3 swaps.", citedFactIds: ["k", "d"] }, kcal)).toEqual([]);
    expect(groundingProblems({ message: "Aim for 8 hours of sleep and 0.5 kg a week.", citedFactIds: ["k"] }, kcal)).toEqual(["number 8 is not in the facts", "number 0.5 is not in the facts"]);
  });
  it("flags invented numbers and unknown ids", () => {
    expect(groundingProblems({ message: "Eat 180 g protein.", citedFactIds: ["x"] }, facts)).toEqual(["cites unknown fact x", "number 180 is not in the facts"]);
  });
});

describe("routerConfig", () => {
  it("fills every task slot with a validated route", () => {
    expect(routerConfigSchema.parse(routerConfig)).toEqual(routerConfig);
    expect(Object.keys(routerConfig).sort()).toEqual(["coaching", "food_parse", "workout_parse"]);
  });
});
