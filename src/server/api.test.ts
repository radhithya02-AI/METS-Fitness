import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRepositories } from "@/data/repositories";
import { ok } from "@/domain/result";
import { testDb } from "@/test/db";
import { habit, meal, profile, target, USER, uuid7, weight, workout } from "@/test/fixtures";
import { createApi, type Api } from "./api";
import { devAuth } from "./auth";

const NOW = new Date("2026-12-12T06:00:00Z"); // 11:30 in Kolkata
const BASE = "http://test/api/v1";

let api: Api;
beforeEach(async () => {
  api = createApi({ repos: createRepositories(await testDb()), authenticate: async () => ok(USER), now: () => NOW });
});

const req = (path: string, method = "GET", body?: unknown) =>
  new Request(`${BASE}${path}`, { method, ...(body !== undefined && { body: JSON.stringify(body) }) });
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const post = (entity: string, body: unknown) => api.create(req(`/${entity}`, "POST", body), entity).then(json);

describe("entity endpoints", () => {
  it("creates, reads, lists, updates and deletes a meal", async () => {
    const m = meal();
    expect(await post("meals", m)).toMatchObject({ status: 201, body: { data: { id: m.id, version: 1 } } });
    expect(await json(await api.get(req(`/meals/${m.id}`), "meals", m.id))).toMatchObject({ status: 200, body: { data: { id: m.id } } });
    expect((await json(await api.list(req("/meals?from=2026-12-12&to=2026-12-12"), "meals"))).body.data).toHaveLength(1);

    const moved = await api.update(req(`/meals/${m.id}`, "PATCH", { version: 1, data: { ...m, localDate: "2026-12-10" } }), "meals", m.id);
    expect(await json(moved)).toMatchObject({ status: 200, body: { data: { localDate: "2026-12-10", version: 2 } } });

    const staleEdit = await api.update(req(`/meals/${m.id}`, "PATCH", { version: 1, data: m }), "meals", m.id);
    expect(await json(staleEdit)).toMatchObject({ status: 409, body: { error: { code: "conflict" } } });

    expect((await api.remove(req(`/meals/${m.id}?version=2`, "DELETE"), "meals", m.id)).status).toBe(200);
    expect((await api.get(req(`/meals/${m.id}`), "meals", m.id)).status).toBe(404);
  });

  it("returns field errors for invalid bodies", async () => {
    const res = await post("meals", { ...meal(), items: [] });
    expect(res).toMatchObject({ status: 400, body: { error: { code: "validation", fieldErrors: { items: expect.any(Array) } } } });
    expect((await post("meals", undefined)).status).toBe(400);
  });

  it("guards dates in the user's timezone", async () => {
    await post("profile", profile());
    expect((await post("meals", meal({ localDate: "2026-12-13" }))).status).toBe(400);
    expect((await post("meals", meal({ localDate: "2025-12-01" }))).status).toBe(400);
    expect((await post("meals", meal({ localDate: "2026-12-12" }))).status).toBe(201);
  });

  it("returns warnings without blocking the save", async () => {
    const res = await post("meals", meal({ items: [{ name: "Odd", quantity: 1, unit: "serving", grams: 100, kcal: 500, proteinG: 1, carbsG: 1, fatG: 1 }] }));
    expect(res).toMatchObject({ status: 201, body: { warnings: [{ code: "macro_mismatch" }] } });
    await post("weights", weight("2026-12-11", 80));
    expect((await post("weights", weight("2026-12-12", 83))).body.warnings).toEqual([expect.objectContaining({ code: "weight_jump" })]);
    expect((await post("targets", target({ kcal: 1100, proteinG: 90, carbsG: 105, fatG: 37 }))).body.warnings).toHaveLength(1);
  });

  it("checks cross-record rules", async () => {
    expect((await post("profile", profile({ birthDate: "2020-01-01" }))).status).toBe(400);
    expect((await post("workouts", workout(uuid7()))).status).toBe(400);
    const ex = { id: uuid7(), name: "Bench press", kind: "strength" };
    await post("exercises", ex);
    expect((await post("workouts", workout(ex.id))).status).toBe(201);

    const h = habit({ kind: "check", target: undefined });
    expect((await post("habitLogs", { id: uuid7(), habitId: h.id, localDate: "2026-12-12", value: 1 })).status).toBe(400);
    await post("habits", h);
    expect((await post("habitLogs", { id: uuid7(), habitId: h.id, localDate: "2026-12-12", value: 4 })).status).toBe(400);
    expect((await post("habitLogs", { id: uuid7(), habitId: h.id, localDate: "2026-12-12", value: 1 })).status).toBe(201);
  });

  it("rejects bad ids, versions, entities and queries", async () => {
    expect((await json(await api.list(req("/sneakers"), "sneakers"))).status).toBe(404);
    expect((await api.get(req("/meals/abc"), "meals", "abc")).status).toBe(404);
    expect((await api.update(req("/meals/abc", "PATCH", {}), "meals", "abc")).status).toBe(404);
    expect((await api.remove(req("/meals/abc", "DELETE"), "meals", "abc")).status).toBe(404);
    const id = uuid7();
    expect((await api.update(req(`/meals/${id}`, "PATCH", { data: meal() }), "meals", id)).status).toBe(400);
    expect((await api.update(req(`/meals/${id}`, "PATCH", { version: 1, data: {} }), "meals", id)).status).toBe(400);
    expect((await api.remove(req(`/meals/${id}`, "DELETE"), "meals", id)).status).toBe(400);
    expect((await api.list(req("/meals?from=yesterday"), "meals")).status).toBe(400);
  });
});

describe("day summary endpoint", () => {
  it("summarises the day", async () => {
    await post("targets", target());
    await post("meals", meal());
    const { status, body } = await json(await api.day(req("/day/2026-12-12"), "2026-12-12"));
    expect(status).toBe(200);
    expect(body.data.nutrition).toMatchObject({ logged: true, remainingKcal: 1900 });
  });
  it("rejects invalid dates", async () => {
    expect((await api.day(req("/day/2026-02-31"), "2026-02-31")).status).toBe(400);
  });
});

describe("failure envelopes", () => {
  it("reports a missing database", async () => {
    const noDb = createApi({ repos: null, authenticate: async () => ok(USER), now: () => NOW });
    expect(await json(await noDb.list(req("/meals"), "meals"))).toMatchObject({ status: 500, body: { error: { code: "internal" } } });
  });
  it("turns unexpected errors into a 500", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = createApi({ repos: null, authenticate: async () => { throw new Error("boom"); }, now: () => NOW });
    expect((await broken.day(req("/day/2026-12-12"), "2026-12-12")).status).toBe(500);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
  it("returns 401 when not signed in", async () => {
    const anon = createApi({ repos: null, authenticate: devAuth({ NODE_ENV: "production" }), now: () => NOW });
    expect(await json(await anon.list(req("/meals"), "meals"))).toMatchObject({ status: 401, body: { error: { code: "unauthorized" } } });
  });
});

describe("devAuth", () => {
  const r = new Request(BASE);
  it("uses DEV_USER_ID outside production", async () => {
    expect(await devAuth({ NODE_ENV: "development", DEV_USER_ID: USER })(r)).toEqual({ ok: true, value: USER });
    expect((await devAuth({ NODE_ENV: "development" })(r)).ok).toBe(false);
    expect((await devAuth({ NODE_ENV: "production", DEV_USER_ID: USER })(r)).ok).toBe(false);
  });
});
