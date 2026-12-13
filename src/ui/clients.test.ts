import { describe, expect, it, vi } from "vitest";
import { weight } from "@/test/fixtures";
import { weightLogInput } from "@/domain/weight";
import { assist, entityClient } from "./api-client";
import { authClient, safeNext } from "./auth/auth-client";

const server = { userId: "0190f0a0-0000-7000-8000-000000000001", version: 1, createdAt: "2026-12-12T00:00:00Z", updatedAt: "2026-12-12T00:00:00Z", deletedAt: null };
const reply = (status: number, body: unknown) => vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));

describe("entityClient", () => {
  const w = weightLogInput.parse(weight("2026-12-12", 80));

  it("lists with an optional date range", async () => {
    const f = reply(200, { data: [{ ...w, ...server }] });
    const c = entityClient("weights", f as unknown as typeof fetch);
    expect(await c.list({ from: "2026-12-01", to: undefined })).toMatchObject({ ok: true, value: [{ id: w.id, version: 1 }] });
    expect(f.mock.calls[0]![0]).toBe("/api/v1/weights?from=2026-12-01");
    await c.list();
    expect(f.mock.calls[1]![0]).toBe("/api/v1/weights");
  });

  it("creates, updates and deletes, returning warnings", async () => {
    const f = reply(201, { data: { ...w, ...server }, warnings: [{ code: "weight_jump", message: "Big jump" }] });
    const c = entityClient("weights", f as unknown as typeof fetch);
    expect(await c.create(w)).toMatchObject({ ok: true, value: { warnings: [{ code: "weight_jump" }] } });
    expect(f.mock.calls[0]![1]).toMatchObject({ method: "POST", body: JSON.stringify(w) });
    await c.update(3, w);
    expect(f.mock.calls[1]).toEqual([`/api/v1/weights/${w.id}`, expect.objectContaining({ method: "PATCH", body: JSON.stringify({ version: 3, data: w }) })]);
    await c.remove({ id: w.id, version: 4 });
    expect(f.mock.calls[2]).toEqual([`/api/v1/weights/${w.id}?version=4`, expect.objectContaining({ method: "DELETE" })]);
    expect(f.mock.calls[2]![1]).not.toHaveProperty("body");
  });

  it("defaults missing or malformed warnings to none", async () => {
    const c = entityClient("weights", reply(200, { data: { ...w, ...server }, warnings: "nope" }) as unknown as typeof fetch);
    expect(await c.create(w)).toMatchObject({ ok: true, value: { warnings: [] } });
  });

  it("passes validation errors through", async () => {
    const error = { code: "validation", message: "Some fields need attention.", fieldErrors: { weightKg: ["Required."] }, retryable: false };
    expect(await entityClient("weights", reply(400, { error }) as unknown as typeof fetch).create(w)).toEqual({ ok: false, error });
  });
});

describe("authClient", () => {
  it("posts credentials to Better Auth", async () => {
    const f = reply(200, { token: "x" });
    const a = authClient(f as unknown as typeof fetch);
    expect(await a.signIn("a@b.co", "pw")).toEqual({ ok: true, value: null });
    expect(f.mock.calls[0]).toEqual(["/api/auth/sign-in/email", expect.objectContaining({ method: "POST", body: JSON.stringify({ email: "a@b.co", password: "pw" }) })]);
    await a.signUp("Adhi", "a@b.co", "pw");
    expect(f.mock.calls[1]![0]).toBe("/api/auth/sign-up/email");
    await a.signOut();
    expect(f.mock.calls[2]![0]).toBe("/api/auth/sign-out");
    await a.deleteAccount("pw");
    expect(f.mock.calls[3]).toEqual(["/api/auth/delete-user", expect.objectContaining({ body: JSON.stringify({ password: "pw" }) })]);
    expect(await authClient(reply(500, {}) as unknown as typeof fetch).deleteAccount("pw")).toMatchObject({ error: { message: "Couldn't delete the account. Sign in again and retry." } });
  });

  it("explains failures in plain words", async () => {
    const a = (status: number, body: unknown) => authClient(reply(status, body) as unknown as typeof fetch).signIn("a@b.co", "pw");
    expect(await a(401, { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" })).toMatchObject({ ok: false, error: { code: "unauthorized", message: "That email and password don't match." } });
    expect(await a(400, { code: "SOMETHING_NEW", message: "Server says no" })).toMatchObject({ error: { message: "Server says no" } });
    expect(await a(500, "oops")).toMatchObject({ error: { code: "internal", message: "Sign-in failed. Try again." } });
    expect(await a(429, {})).toMatchObject({ error: { message: "Too many attempts. Wait a minute and try again." } });
    const offline = authClient(vi.fn(async () => { throw new TypeError("offline"); }) as unknown as typeof fetch);
    expect(await offline.signIn("a@b.co", "pw")).toMatchObject({ error: { code: "network", retryable: true } });
  });

  it("refreshes the session without throwing", async () => {
    const f = reply(200, {});
    await authClient(f as unknown as typeof fetch).refreshSession();
    expect(f.mock.calls[0]![0]).toBe("/api/auth/get-session");
    await expect(authClient(vi.fn(async () => { throw new TypeError("offline"); }) as unknown as typeof fetch).refreshSession()).resolves.toBeUndefined();
  });

  it("reads the account name from the session, or null", async () => {
    expect(await authClient(reply(200, { user: { name: "Adhi" } }) as unknown as typeof fetch).accountName()).toBe("Adhi");
    expect(await authClient(reply(200, null) as unknown as typeof fetch).accountName()).toBeNull();
    expect(await authClient(reply(401, {}) as unknown as typeof fetch).accountName()).toBeNull();
    expect(await authClient(vi.fn(async () => { throw new TypeError("offline"); }) as unknown as typeof fetch).accountName()).toBeNull();
  });
});

describe("safeNext", () => {
  const origin = "https://mets.example";
  it("keeps same-site paths and drops everything else", () => {
    expect(safeNext("/nutrition?x=1", origin)).toBe("/nutrition?x=1");
    expect(safeNext(null, origin)).toBe("/");
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com/x", "\\\\evil.com"]) expect(safeNext(bad, origin)).toBe("/");
  });
});

describe("assist client", () => {
  it("posts to the assistant endpoints and validates replies", async () => {
    const f = reply(200, { data: { message: "Nice.", facts: [], model: "claude-sonnet-5-5" } });
    vi.stubGlobal("fetch", f);
    expect(await assist.coach("2026-12-12", "protein?")).toMatchObject({ ok: true, value: { message: "Nice." } });
    expect(f.mock.calls[0]).toEqual(["/api/v1/assist/coach", expect.objectContaining({ method: "POST", body: JSON.stringify({ localDate: "2026-12-12", question: "protein?" }) })]);
    await assist.coach("2026-12-12");
    expect(f.mock.calls[1]![1]!.body).toBe(JSON.stringify({ localDate: "2026-12-12" }));
    vi.stubGlobal("fetch", reply(503, { error: { code: "ai_unavailable", message: "Busy", retryable: true } }));
    expect(await assist.food("eggs")).toMatchObject({ ok: false, error: { code: "ai_unavailable" } });
    vi.stubGlobal("fetch", reply(200, { data: { exercises: "nope" } }));
    expect(await assist.workout("bench")).toMatchObject({ ok: false, error: { code: "internal" } });
    vi.unstubAllGlobals();
  });
});
