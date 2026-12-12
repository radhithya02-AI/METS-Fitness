import type { z } from "zod";
import { appErrorSchema, fail, ok, type Result } from "@/domain/result";

/** GETs a JSON envelope from the API and validates `data` against the expected schema. */
export async function getJson<S extends z.ZodType>(path: string, schema: S, fetcher: typeof fetch = fetch): Promise<Result<z.output<S>>> {
  let res: Response;
  try {
    res = await fetcher(path, { headers: { accept: "application/json" } });
  } catch {
    return fail("network", "Can't reach the server. Check your connection.");
  }
  const body = (await res.json().catch(() => undefined)) as { data?: unknown; error?: unknown } | undefined;
  if (!res.ok) {
    const error = appErrorSchema.safeParse(body?.error);
    return error.success ? { ok: false, error: error.data } : fail(res.status >= 500 ? "internal" : "network", `The server answered ${res.status}.`);
  }
  const data = schema.safeParse(body?.data);
  return data.success ? ok(data.data) : fail("internal", "The server sent something unexpected.");
}
