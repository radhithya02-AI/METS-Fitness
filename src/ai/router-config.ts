import { z } from "zod";
import type { TaskName } from "./contracts";

const PROVIDERS = ["anthropic", "openai", "google"] as const;
export type Provider = (typeof PROVIDERS)[number];

const route = z.object({ provider: z.enum(PROVIDERS), model: z.string().min(1) });

const taskRoute = z.object({
  primary: route,
  fallback: route.optional(),
  timeoutMs: z.number().int().min(500).max(60_000),
  /** Below this, results are shown to the user for confirmation before saving. */
  minConfidence: z.number().min(0).max(1),
  /** "candidate" until the task's fixture eval has been run against it. */
  status: z.enum(["candidate", "verified"]),
  evidence: z.string().min(1),
});
export type TaskRoute = z.infer<typeof taskRoute>;

export const routerConfigSchema = z.object({
  food_parse: taskRoute,
  workout_parse: taskRoute,
  coaching: taskRoute,
}) satisfies z.ZodType<Record<TaskName, TaskRoute>>;
export type RouterConfig = z.infer<typeof routerConfigSchema>;

/**
 * OpenAI strict schemas need every field required: before routing workout_parse (optional set
 * fields) to OpenAI, make those fields nullable in its contract.
 *
 * Which model serves each task. Changing a model is an edit here plus an eval run, never a code
 * change. Research behind each choice: docs/ai-routing.md (Dec 2026).
 */
export const routerConfig: RouterConfig = routerConfigSchema.parse({
  food_parse: {
    primary: { provider: "openai", model: "gpt-5-mini" },
    fallback: { provider: "anthropic", model: "claude-haiku-5-5" },
    timeoutMs: 8000,
    minConfidence: 0.6,
    status: "candidate",
    evidence: "FoodScribe (medRxiv 2026): GPT-5-mini parsing + USDA lookup had the lowest calorie error (70 kcal MAE, F1 0.88 at ±100 kcal) vs Claude Sonnet 4.6 (101) and DeepSeek V3.2 (181). Haiku 5.5 is an unbenchmarked low-cost fallback.",
  },
  workout_parse: {
    primary: { provider: "anthropic", model: "claude-haiku-5-5" },
    fallback: { provider: "google", model: "gemini-3.1-flash-lite" },
    timeoutMs: 5000,
    minConfidence: 0.7,
    status: "candidate",
    evidence: "No public benchmark for workout-text parsing. Simple structured extraction, so the cheapest fast models with schema-constrained output; to be ranked by our own fixture eval.",
  },
  coaching: {
    primary: { provider: "anthropic", model: "claude-sonnet-5-5" },
    fallback: { provider: "openai", model: "gpt-5.5" },
    timeoutMs: 15000,
    minConfidence: 0,
    status: "candidate",
    evidence: "MoveBench (arXiv 2610.26185): Claude 4.6 Opus top overall (0.943), GPT-5.2 0.929, GPT-5.5 0.927. Sonnet 5.5 is the current-generation, lower-cost Claude tier; every reply must also pass the grounding check.",
  },
});
