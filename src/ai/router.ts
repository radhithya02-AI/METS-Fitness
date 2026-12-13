import type { z } from "zod";
import { fail, ok, parseWith, type Result } from "@/domain/result";
import { TASKS, type TaskInput, type TaskName, type TaskOutput } from "./contracts";
import type { Provider, RouterConfig } from "./router-config";

type GenerateRequest = {
  model: string;
  instructions: string;
  input: unknown;
  /** Schema the provider constrains its output to; each adapter converts it to its own format. */
  output: z.ZodType;
  signal: AbortSignal;
};

/** One per provider SDK. Adapters only transport; validation stays in this module. */
export interface ModelAdapter {
  generate(request: GenerateRequest): Promise<unknown>;
}

export type Adapters = Partial<Record<Provider, ModelAdapter>>;

export type TaskResult<K extends TaskName> = {
  output: TaskOutput<K>;
  model: string;
  /** Low confidence: show the result for the user to confirm instead of saving it directly. */
  needsConfirmation: boolean;
};

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await Promise.race([
      run(controller.signal),
      new Promise<never>((_, reject) => controller.signal.addEventListener("abort", () => reject(new Error("timeout")))),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** True when at least one of the task's routes has a provider key set. */
export function canRun(task: TaskName, deps: { adapters: Adapters; config: RouterConfig }): boolean {
  const { primary, fallback } = deps.config[task];
  return [primary, fallback].some((route) => route && deps.adapters[route.provider]);
}

/**
 * Runs a task on its primary model, then its fallback. A model's answer is used only if it
 * arrives in time, matches the output schema and passes the task's own check (coaching: grounding).
 */
export async function runTask<K extends TaskName>(
  task: K,
  rawInput: TaskInput<K>,
  deps: { adapters: Adapters; config: RouterConfig },
): Promise<Result<TaskResult<K>>> {
  const contract = TASKS[task];
  const input = parseWith(contract.input, rawInput);
  if (!input.ok) return input;

  const config = deps.config[task];
  for (const route of [config.primary, config.fallback]) {
    const adapter = route && deps.adapters[route.provider];
    if (!route || !adapter) continue;
    // Only the reason is logged, never the user's text.
    const skip = (reason: string) => console.warn(`[ai] ${task} on ${route.model} not used: ${reason}`);
    try {
      const raw = await withTimeout(config.timeoutMs, (signal) =>
        adapter.generate({ model: route.model, instructions: contract.instructions, input: input.value, output: contract.output, signal }));
      const parsed = contract.output.safeParse(raw);
      if (!parsed.success) {
        skip("output failed validation");
        continue;
      }
      const output = parsed.data as TaskOutput<K>;
      const check = "check" in contract ? (contract.check as (o: TaskOutput<K>, i: unknown) => string[]) : undefined;
      const problems = check?.(output, input.value) ?? [];
      if (problems.length) {
        skip(problems.join("; "));
        continue;
      }
      const confidence = (contract.confidence as (o: TaskOutput<K>) => number)(output);
      return ok({ output, model: route.model, needsConfirmation: confidence < config.minConfidence });
    } catch (error) {
      skip(error instanceof Error ? error.message : "provider error");
    }
  }
  return fail("ai_unavailable", "The assistant couldn't handle that right now. You can enter it manually.");
}
