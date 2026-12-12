import { z } from "zod";
import type { Repositories } from "@/data/repositories";
import type { Repository } from "@/data/repository";
import { idSchema } from "@/domain/base";
import { ENTITIES, isEntityName, type EntityName } from "@/domain/entities";
import { fail, ok, parseWith, type Result } from "@/domain/result";
import { daySummary } from "@/domain/summary";
import { addDays, localDateSchema } from "@/domain/time";
import { TREND_WINDOW_DAYS } from "@/domain/weight";
import type { Authenticate } from "./auth";
import { readJson, respond } from "./http";
import { checkRules } from "./rules";

export type ApiDeps = { repos: Repositories | null; authenticate: Authenticate; now: () => Date };

const listQuery = z.object({ from: localDateSchema.optional(), to: localDateSchema.optional() });
const updateBody = z.object({ version: z.number().int().min(1), data: z.unknown() });
const version = z.coerce.number().int().min(1);

type Session = { userId: string; repos: Repositories };
/** Entity-agnostic view of a repository; values reaching it were validated against the entity schema. */
type AnyRepo = Repository<{ id: string }>;

/** HTTP handlers for every entity plus the day summary. Route files only forward to these. */
export function createApi(deps: ApiDeps) {
  async function session(request: Request): Promise<Result<Session>> {
    const user = await deps.authenticate(request);
    if (!user.ok) return user;
    if (!deps.repos) return fail("internal", "The database isn't configured. Set DATABASE_URL.");
    return ok({ userId: user.value, repos: deps.repos });
  }

  /** Authenticates and turns unexpected errors into a 500 envelope. */
  async function guarded(request: Request, fn: (s: Session) => Promise<Response>): Promise<Response> {
    try {
      const s = await session(request);
      return s.ok ? await fn(s.value) : respond(s);
    } catch (error) {
      console.error(error);
      return respond(fail("internal", "Something went wrong on our side."));
    }
  }

  const forEntity = (request: Request, name: string, fn: (s: Session, entity: EntityName, repo: AnyRepo) => Promise<Response>) =>
    guarded(request, (s) =>
      isEntityName(name) ? fn(s, name, s.repos[name] as unknown as AnyRepo) : Promise.resolve(respond(fail("not_found", `Unknown resource "${name}".`))));

  async function validated(entity: EntityName, body: unknown, s: Session) {
    const value = parseWith(ENTITIES[entity].schema, body);
    if (!value.ok) return value;
    const warnings = await checkRules(entity, value.value as never, ENTITIES[entity].dated, { ...s, now: deps.now() });
    return warnings.ok ? ok({ value: value.value, warnings: warnings.value }) : warnings;
  }

  const notFoundId = () => respond(fail("not_found", "That entry doesn't exist or was deleted."));

  return {
    list: (request: Request, entity: string) =>
      forEntity(request, entity, async (s, _e, repo) => {
        const params = Object.fromEntries(new URL(request.url).searchParams);
        const q = parseWith(listQuery, params);
        return q.ok ? respond(ok(await repo.list(s.userId, q.value))) : respond(q);
      }),

    create: (request: Request, entity: string) =>
      forEntity(request, entity, async (s, e, repo) => {
        const v = await validated(e, await readJson(request), s);
        if (!v.ok) return respond(v);
        return respond(await repo.create(s.userId, v.value.value), 201, v.value.warnings);
      }),

    get: (request: Request, entity: string, id: string) =>
      forEntity(request, entity, async (s, _e, repo) => (idSchema.safeParse(id).success ? respond(await repo.get(s.userId, id)) : notFoundId())),

    update: (request: Request, entity: string, id: string) =>
      forEntity(request, entity, async (s, e, repo) => {
        if (!idSchema.safeParse(id).success) return notFoundId();
        const body = parseWith(updateBody, await readJson(request));
        if (!body.ok) return respond(body);
        const v = await validated(e, body.value.data, s);
        if (!v.ok) return respond(v);
        return respond(await repo.update(s.userId, id, body.value.version, v.value.value), 200, v.value.warnings);
      }),

    remove: (request: Request, entity: string, id: string) =>
      forEntity(request, entity, async (s, _e, repo) => {
        if (!idSchema.safeParse(id).success) return notFoundId();
        const v = parseWith(version, new URL(request.url).searchParams.get("version") ?? undefined);
        return v.ok ? respond(await repo.remove(s.userId, id, v.value)) : respond(v);
      }),

    day: (request: Request, date: string) =>
      guarded(request, async (s) => {
        const d = parseWith(localDateSchema, date);
        if (!d.ok) return respond(d);
        const { repos, userId } = s;
        const day = { from: d.value, to: d.value };
        const [targets, meals, workouts, weights, habits, habitLogs] = await Promise.all([
          repos.targets.list(userId),
          repos.meals.list(userId, day),
          repos.workouts.list(userId, day),
          repos.weights.list(userId, { from: addDays(d.value, -(TREND_WINDOW_DAYS - 1)), to: d.value }),
          repos.habits.list(userId),
          repos.habitLogs.list(userId, day),
        ]);
        return respond(ok(daySummary({ localDate: d.value, targets, meals, workouts, weights, habits, habitLogs })));
      }),
  };
}

export type Api = ReturnType<typeof createApi>;
