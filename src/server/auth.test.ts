import { beforeEach, describe, expect, it } from "vitest";
import { createRepositories } from "@/data/repositories";
import type { Database } from "@/data/repository";
import * as tables from "@/data/tables";
import { testDb } from "@/test/db";
import { habit, meal, profile, weight } from "@/test/fixtures";
import { createApi } from "./api";
import { authEnv, createAuth, sessionAuth, type Auth } from "./auth";

const ORIGIN = "http://test";
let auth: Auth;
let api: ReturnType<typeof createApi>;
let db: Database;

beforeEach(async () => {
  db = await testDb();
  auth = createAuth(db, { secret: "test-secret-that-is-at-least-32-chars", baseURL: ORIGIN });
  api = createApi({ repos: createRepositories(db), authenticate: sessionAuth(auth), now: () => new Date("2026-12-12T06:00:00Z") });
});

let ip = 0;
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  auth.handler(new Request(`${ORIGIN}/api/auth${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": `10.0.0.${++ip}`, ...headers },
    body: JSON.stringify(body),
  }));

/** The session cookie from a Set-Cookie header, as a browser would send it back. */
const cookieFrom = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const signUp = (email = "adhi@example.com", password = "correct horse battery") => post("/sign-up/email", { name: "Adhi", email, password });
const withCookie = (cookie: string, path = "/meals") => new Request(`${ORIGIN}/api/v1${path}`, { headers: { cookie } });

describe("sign-in", () => {
  it("signs up, then authenticates API requests with the session cookie", async () => {
    const res = await signUp();
    expect(res.status).toBe(200);
    const cookie = cookieFrom(res);
    expect(res.headers.getSetCookie()[0]).toMatch(/HttpOnly/i);
    expect(res.headers.getSetCookie()[0]).toMatch(/SameSite=Lax/i);

    const who = await sessionAuth(auth)(withCookie(cookie));
    expect(who).toMatchObject({ ok: true, value: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect((await api.list(withCookie(cookie), "meals")).status).toBe(200);
  });

  it("keeps each user's data separate", async () => {
    const a = cookieFrom(await signUp("a@example.com"));
    const b = cookieFrom(await signUp("b@example.com"));
    const m = meal();
    const create = new Request(`${ORIGIN}/api/v1/meals`, { method: "POST", headers: { cookie: a }, body: JSON.stringify(m) });
    expect((await api.create(create, "meals")).status).toBe(201);
    expect((await api.get(withCookie(b, `/meals/${m.id}`), "meals", m.id)).status).toBe(404);
    expect((await (await api.list(withCookie(b), "meals")).json()).data).toEqual([]);
  });

  it("refuses requests without a valid session", async () => {
    expect(await (await api.list(withCookie(""), "meals")).json()).toMatchObject({ error: { code: "unauthorized" } });
    expect((await api.list(withCookie("better-auth.session_token=forged.value"), "meals")).status).toBe(401);
  });

  it("signs in with the right password only, and sign-out ends the session", async () => {
    await signUp();
    expect((await post("/sign-in/email", { email: "adhi@example.com", password: "wrong password!!" })).status).toBe(401);
    const res = await post("/sign-in/email", { email: "ADHI@example.com", password: "correct horse battery" });
    expect(res.status).toBe(200);
    const cookie = cookieFrom(res);
    expect((await post("/sign-out", {}, { cookie })).status).toBe(200);
    expect((await sessionAuth(auth)(withCookie(cookie))).ok).toBe(false);
  });

  it("rejects short passwords, duplicate emails and other origins", async () => {
    expect((await signUp("x@example.com", "short")).status).toBe(400);
    await signUp();
    expect((await signUp()).ok).toBe(false);
    expect((await post("/sign-in/email", { email: "adhi@example.com", password: "correct horse battery" }, { origin: "https://evil.example" })).status).toBe(403);
  });

  it("rate-limits by the configured trusted header, ignoring a forged x-forwarded-for", async () => {
    auth = createAuth(await testDb(), { secret: "test-secret-that-is-at-least-32-chars", baseURL: ORIGIN, ipHeader: "x-real-client-ip" });
    await signUp();
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await post("/sign-in/email", { email: "adhi@example.com", password: "wrong password!!" }, { "x-real-client-ip": "10.1.1.1" })).status);
    expect(statuses[5]).toBe(429);
  });

  it("treats a blank AUTH_IP_HEADER as unset, so a fresh setup can still sign up and sign in", async () => {
    for (const blank of ["", "   "]) {
      auth = createAuth(await testDb(), { secret: "test-secret-that-is-at-least-32-chars", baseURL: ORIGIN, ipHeader: blank });
      expect((await signUp()).status).toBe(200);
      expect((await post("/sign-in/email", { email: "adhi@example.com", password: "correct horse battery" })).status).toBe(200);
    }
  });

  it("rate-limits repeated sign-in attempts from one address", async () => {
    await signUp();
    const attempt = () => post("/sign-in/email", { email: "adhi@example.com", password: "wrong password!!" }, { "x-forwarded-for": "10.9.9.9" });
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await attempt()).status);
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });
});

/** Rows per entity table, soft-deleted included. */
const counts = async () =>
  Object.fromEntries(await Promise.all(Object.entries(tables).map(async ([name, t]) => [name, (await db.select().from(t)).length] as const)));

describe("account deletion", () => {
  const create = (cookie: string, path: string, body: unknown) =>
    new Request(`${ORIGIN}/api/v1/${path}`, { method: "POST", headers: { cookie }, body: JSON.stringify(body) });

  it("needs the password, then removes the account, its session and every record it owns", async () => {
    const cookie = cookieFrom(await signUp());
    const other = cookieFrom(await signUp("other@example.com"));
    const h = habit();
    for (const [path, body] of [["profile", profile()], ["meals", meal()], ["weights", weight("2026-12-12", 80)], ["habits", h]] as const) {
      expect((await api.create(create(cookie, path, body), path)).status).toBe(201);
    }
    expect((await api.create(create(other, "meals", meal()), "meals")).status).toBe(201);
    expect(await counts()).toMatchObject({ profiles: 1, meals: 2, weights: 1, habits: 1 });

    expect((await post("/delete-user", {}, { cookie })).status).toBe(400);
    expect((await post("/delete-user", { password: "" }, { cookie })).status).toBe(400);
    expect((await post("/delete-user", { password: "wrong password!!" }, { cookie })).status).toBe(400);
    expect((await post("/delete-user", { password: "correct horse battery" }, { cookie })).status).toBe(200);

    expect(await counts()).toMatchObject({ profiles: 0, meals: 1, weights: 0, habits: 0 });
    expect((await sessionAuth(auth)(withCookie(cookie))).ok).toBe(false);
    expect((await post("/sign-in/email", { email: "adhi@example.com", password: "correct horse battery" })).status).toBe(401);
    expect((await api.list(withCookie(other), "meals")).status).toBe(200);
  });
});


describe("authEnv", () => {
  it("uses explicit values first, then Vercel's production domain and header", () => {
    expect(authEnv({ BETTER_AUTH_URL: "https://mets.in", AUTH_IP_HEADER: "x-real-ip", VERCEL: "1", VERCEL_PROJECT_PRODUCTION_URL: "mets.vercel.app" })).toEqual({ baseURL: "https://mets.in", ipHeader: "x-real-ip" });
    expect(authEnv({ BETTER_AUTH_URL: "", AUTH_IP_HEADER: " ", VERCEL: "1", VERCEL_PROJECT_PRODUCTION_URL: "mets.vercel.app" })).toEqual({ baseURL: "https://mets.vercel.app", ipHeader: "x-vercel-forwarded-for" });
    expect(authEnv({})).toEqual({ baseURL: undefined, ipHeader: undefined });
  });
});
