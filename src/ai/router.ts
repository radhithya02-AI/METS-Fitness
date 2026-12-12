import { z } from "zod";
import { fail, ok, parseWith, type Result } from "@/domain/result";
import { TASKS, type TaskInput, type TaskName, type TaskOutput } from "./contracts";
import { groundingProblems } from "./grounding";
import type { Provider, RouterConfig } from "./router-config";

type GenerateRequest = {
  model: string;
  instructions: string;
  input: unknown;
  /** JSON Schema the provider must constrain its output to. */
  outputSchema: Record<string, unknown>;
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

/**
 * Runs a task on its primary model, then its fallback. A model's answer is used only if it
 * arrives in time, matches the output schema and, for coaching, passes the grounding check.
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
  const outputSchema = z.toJSONSchema(contract.output) as Record<string, unknown>;

  for (const route of [config.primary, config.fallback]) {
    const adapter = route && deps.adapters[route.provider];
    if (!route || !adapter) continue;
    try {
      const raw = await withTimeout(config.timeoutMs, (signal) =>
        adapter.generate({ model: route.model, instructions: contract.instructions, input: input.value, outputSchema, signal }));
      const parsed = contract.output.safeParse(raw);
      if (!parsed.success) continue;
      const output = parsed.data as TaskOutput<K>;
      if (task === "coaching" && groundingProblems(output as TaskOutput<"coaching">, (input.value as TaskInput<"coaching">).facts).length) continue;
      const confidence = (contract.confidence as (o: TaskOutput<K>) => number)(output);
      return ok({ output, model: route.model, needsConfirmation: confidence < config.minConfidence });
    } catch {
      // Timeout or provider error: try the next route.
    }
  }
  return fail("ai_unavailable", "The assistant couldn't handle that right now. You can enter it manually.");
}
