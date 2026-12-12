import { describe, expect, it } from "vitest";
import { adaptersFromEnv } from "@/ai/adapters";
import { routerConfig, type RouterConfig } from "@/ai/router-config";
import type { TaskName } from "@/ai/contracts";
import { catalogFor } from "@/test/fixtures";
import { assistFood, assistWorkout, coachFromFacts, type AssistDeps } from "../assist";
import { fdcLookup } from "../fdc";
import { COACH_CASES, FOOD_CASES, WORKOUT_CASES } from "./cases";
import { scoreCoach, scoreFood, scoreWorkout, type Score } from "./score";

/**
 * Live eval: `npm run eval`. Sends every case to each configured model on its own (primary and
 * fallback separately) and prints pass rate, failures and p90 latency. Needs the provider keys and
 * FDC_API_KEY in the environment and costs a few cents per run. Skipped in `npm test`.
 */
const LIVE = process.env.EVAL_LIVE === "1";

type Run = (deps: AssistDeps) => Promise<{ score: Score | null; ms: number }>[];

const timed = async (fn: () => Promise<Score | null>) => {
  const start = performance.now();
  const score = await fn();
  return { score, ms: performance.now() - start };
};

const RUNS: Record<TaskName, Run> = {
  food_parse: (deps) => FOOD_CASES.map((c) => timed(async () => { const r = await assistFood(c.text, deps); return r.ok ? scoreFood(r.value, c) : null; })),
  workout_parse: (deps) => WORKOUT_CASES.map((c) => timed(async () => {
    const catalog = catalogFor(c.catalog);
    const r = await assistWorkout(c.text, catalog, deps);
    return r.ok ? scoreWorkout(r.value, c, catalog) : null;
  })),
  coaching: (deps) => COACH_CASES.map((c) => timed(async () => { const r = await coachFromFacts(c.facts, c.question, deps); return r.ok ? scoreCoach(r.value, c) : null; })),
};

describe.skipIf(!LIVE)("live eval", () => {
  const adapters = adaptersFromEnv(process.env);
  const foods = process.env.FDC_API_KEY ? fdcLookup(process.env.FDC_API_KEY) : null;

  for (const task of Object.keys(RUNS) as TaskName[]) {
    for (const slot of ["primary", "fallback"] as const) {
      const route = routerConfig[task][slot];
      it.runIf(route && adapters[route.provider])(`${task} on ${route?.model} (${slot})`, async () => {
        const config: RouterConfig = { ...routerConfig, [task]: { ...routerConfig[task], primary: route, fallback: undefined } };
        const results = await Promise.all(RUNS[task]({ adapters, config, foods }));
        const passed = results.filter((r) => r.score?.pass).length;
        const unavailable = results.filter((r) => !r.score).length;
        const p90 = results.map((r) => r.ms).sort((a, b) => a - b)[Math.ceil(results.length * 0.9) - 1]!;
        console.log(`${task} ${route!.model}: ${passed}/${results.length} passed, ${unavailable} unavailable (error, invalid or ungrounded), p90 ${Math.round(p90)} ms`);
        for (const r of results) if (r.score && !r.score.pass) console.log(`  - ${r.score.problems.join("; ")}`);
        expect(results.length).toBeGreaterThan(0);
      }, 120_000);
    }
  }
});
