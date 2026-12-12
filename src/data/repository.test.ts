import { beforeEach, describe, expect, it } from "vitest";
import { habitInput, habitLogInput } from "@/domain/habit";
import { mealEntryInput } from "@/domain/meal";
import { userProfileInput } from "@/domain/profile";
import { habit, meal, OTHER_USER, profile, USER, uuid7 } from "@/test/fixtures";
import { testDb } from "@/test/db";
import { createRepositories, type Repositories } from "./repositories";
import type { Database } from "./repository";
import { meals } from "./tables";

let db: Database;
let repos: Repositories;
beforeEach(async () => {
  db = await testDb();
  repos = createRepositories(db);
});

const aMeal = (over: Record<string, unknown> = {}) => mealEntryInput.parse(meal(over));

describe("repository", () => {
  it("creates with server fields and reads back", async () => {
    const m = aMeal();
    const created = await repos.meals.create(USER, m);
    expect(created).toMatchObject({ ok: true, value: { ...m, userId: USER, version: 1, deletedAt: null } });
    expect(await repos.meals.get(USER, m.id)).toEqual(created);
  });

  it("is idempotent on retried creates", async () => {
    const m = aMeal();
    await repos.meals.create(USER, m);
    const again = await repos.meals.create(USER, { ...m, note: "retry" });
    expect(again.ok && again.value.note).toBeUndefined();
    expect(await repos.meals.list(USER)).toHaveLength(1);
  });

  it("isolates users", async () => {
    const m = aMeal();
    await repos.meals.create(USER, m);
    expect(await repos.meals.get(OTHER_USER, m.id)).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await repos.meals.create(OTHER_USER, m)).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await repos.meals.list(OTHER_USER)).toEqual([]);
  });

  it("filters lists by date range in date order", async () => {
    for (const d of ["2026-12-12", "2026-12-10", "2026-12-11"]) await repos.meals.create(USER, aMeal({ localDate: d }));
    const list = await repos.meals.list(USER, { from: "2026-12-11", to: "2026-12-12" });
    expect(list.map((m) => m.localDate)).toEqual(["2026-12-11", "2026-12-12"]);
  });

  it("updates with optimistic concurrency and supports back-dating", async () => {
    const m = aMeal();
    await repos.meals.create(USER, m);
    const moved = await repos.meals.update(USER, m.id, 1, { ...m, localDate: "2026-12-01" });
    expect(moved).toMatchObject({ ok: true, value: { version: 2, localDate: "2026-12-01" } });
    expect(await repos.meals.list(USER, { from: "2026-12-12" })).toEqual([]);
    expect(await repos.meals.update(USER, m.id, 1, m)).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await repos.meals.update(USER, m.id, 2, { ...m, id: uuid7() })).toMatchObject({ ok: false, error: { code: "validation" } });
  });

  it("soft-deletes and hides deleted rows", async () => {
    const m = aMeal();
    await repos.meals.create(USER, m);
    expect(await repos.meals.remove(USER, m.id, 1)).toMatchObject({ ok: true, value: { version: 2 } });
    expect(await repos.meals.get(USER, m.id)).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await repos.meals.list(USER)).toEqual([]);
    expect(await repos.meals.remove(USER, m.id, 2)).toMatchObject({ ok: false, error: { code: "not_found" } });
    const ghost = aMeal();
    expect(await repos.meals.update(USER, ghost.id, 1, ghost)).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  it("allows one profile per user", async () => {
    await repos.profile.create(USER, userProfileInput.parse(profile()));
    expect(await repos.profile.create(USER, userProfileInput.parse(profile()))).toMatchObject({ ok: false, error: { code: "conflict" } });
  });

  it("allows one log per habit per day", async () => {
    const h = habitInput.parse(habit());
    await repos.habits.create(USER, h);
    const log = () => habitLogInput.parse({ id: uuid7(), habitId: h.id, localDate: "2026-12-12", value: 3 });
    await repos.habitLogs.create(USER, log());
    expect(await repos.habitLogs.create(USER, log())).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await repos.habitLogs.list(USER, { parentId: h.id })).toHaveLength(1);
  });

  it("refuses to return a row that no longer matches its schema", async () => {
    const m = aMeal();
    await db.insert(meals).values({ id: m.id, userId: USER, localDate: m.localDate, data: { ...m, items: [] } });
    await expect(repos.meals.get(USER, m.id)).rejects.toThrow();
  });
});
