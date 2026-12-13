import { z } from "zod";
import { assistStatusSchema, coachAssistSchema, foodAssistSchema, workoutAssistSchema } from "@/domain/assist";
import { ENTITIES, storedSchema, type EntityName, type EntityValue, type Stored } from "@/domain/entities";
import { appErrorSchema, fail, ok, type Result, type Warning } from "@/domain/result";

type Fetcher = typeof fetch;
const warningsSchema = z.array(z.object({ code: z.string(), message: z.string(), path: z.string().optional() })).default([]);

/** Calls the API and validates `data` against the expected schema. Never throws. */
async function call<S extends z.ZodType>(
  method: string,
  path: string,
  schema: S,
  body: unknown,
  fetcher: Fetcher,
): Promise<Result<{ data: z.output<S>; warnings: Warning[] }>> {
  let res: Response;
  try {
    res = await fetcher(path, {
      method,
      headers: { accept: "application/json", ...(body !== undefined && { "content-type": "application/json" }) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  } catch {
    return fail("network", "Can't reach the server. Check your connection.");
  }
  const json = (await res.json().catch(() => undefined)) as { data?: unknown; error?: unknown; warnings?: unknown } | undefined;
  if (!res.ok) {
    const error = appErrorSchema.safeParse(json?.error);
    return error.success ? { ok: false, error: error.data } : fail(res.status >= 500 ? "internal" : "network", `The server answered ${res.status}.`);
  }
  const data = schema.safeParse(json?.data);
  if (!data.success) return fail("internal", "The server sent something unexpected.");
  return ok({ data: data.data, warnings: warningsSchema.catch([]).parse(json?.warnings) });
}

/** GETs a JSON envelope from the API and validates `data` against the expected schema. */
export async function getJson<S extends z.ZodType>(path: string, schema: S, fetcher: Fetcher = fetch): Promise<Result<z.output<S>>> {
  const r = await call("GET", path, schema, undefined, fetcher);
  return r.ok ? ok(r.value.data) : r;
}

/** POSTs a JSON body and validates `data`, e.g. for the assistant endpoints. */
async function postJson<S extends z.ZodType>(path: string, body: unknown, schema: S, fetcher: Fetcher = fetch): Promise<Result<z.output<S>>> {
  const r = await call("POST", path, schema, body, fetcher);
  return r.ok ? ok(r.value.data) : r;
}

/** The result of a save: the stored entity plus any soft warnings the server attached. */
export type Saved<E extends EntityName> = { data: Stored<E>; warnings: Warning[] };

/** Typed CRUD for one entity over `/api/v1/{entity}`. */
export function entityClient<E extends EntityName>(entity: E, fetcher: Fetcher = (input, init) => fetch(input, init)) {
  const one = storedSchema(entity);
  const base = `/api/v1/${entity}`;
  return {
    list: (range: { from?: string; to?: string } = {}) => {
      const q = new URLSearchParams(Object.entries(range).filter((e): e is [string, string] => e[1] !== undefined)).toString();
      return getJson(q ? `${base}?${q}` : base, z.array(one), fetcher);
    },
    create: (value: EntityValue<E>): Promise<Result<Saved<E>>> => call("POST", base, one, value, fetcher),
    update: (version: number, value: EntityValue<E>): Promise<Result<Saved<E>>> =>
      call("PATCH", `${base}/${value.id}`, one, { version, data: value }, fetcher),
    remove: (stored: { id: string; version: number }): Promise<Result<Saved<E>>> =>
      call("DELETE", `${base}/${stored.id}?version=${stored.version}`, one, undefined, fetcher),
  };
}

export type EntityClient<E extends EntityName> = ReturnType<typeof entityClient<E>>;

/** One client per entity, e.g. `api.meals.list({ from, to })`. */
export const api = Object.fromEntries((Object.keys(ENTITIES) as EntityName[]).map((n) => [n, entityClient(n)])) as { [E in EntityName]: EntityClient<E> };

/** The assistant endpoints. Results are drafts for the user to review in the form. */
export const assist = {
  status: () => getJson("/api/v1/assist", assistStatusSchema),
  food: (text: string) => postJson("/api/v1/assist/food", { text }, foodAssistSchema),
  workout: (text: string) => postJson("/api/v1/assist/workout", { text }, workoutAssistSchema),
  coach: (localDate: string, question?: string) => postJson("/api/v1/assist/coach", { localDate, ...(question && { question }) }, coachAssistSchema),
};
