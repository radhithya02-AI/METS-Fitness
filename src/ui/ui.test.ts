import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { fail, ok } from "@/domain/result";
import { getJson } from "./api-client";
import { isActive, NAV_ITEMS } from "./nav";
import { fromResult } from "./request-state";

describe("nav", () => {
  it("has five destinations with unique routes", () => {
    expect(new Set(NAV_ITEMS.map((i) => i.href)).size).toBe(5);
  });
  it("matches nested routes but not Today everywhere", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/", "/nutrition")).toBe(false);
    expect(isActive("/nutrition", "/nutrition/meals/1")).toBe(true);
    expect(isActive("/nutrition", "/nutritionist")).toBe(false);
  });
});

describe("fromResult", () => {
  it("maps results to request states", () => {
    expect(fromResult(ok(1))).toEqual({ status: "success", data: 1 });
    expect(fromResult(fail("network", "x"))).toMatchObject({ status: "error", error: { code: "network" } });
  });
});

describe("getJson", () => {
  const schema = z.object({ n: z.number() });
  const respondWith = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it("returns validated data", async () => {
    expect(await getJson("/x", schema, respondWith(200, { data: { n: 1 } }))).toEqual({ ok: true, value: { n: 1 } });
  });
  it("passes the server's error envelope through", async () => {
    const error = { code: "unauthorized", message: "Sign in", retryable: false };
    expect(await getJson("/x", schema, respondWith(401, { error }))).toEqual({ ok: false, error });
  });
  it("handles offline, non-JSON and unexpected responses", async () => {
    const offline = vi.fn(async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch;
    expect(await getJson("/x", schema, offline)).toMatchObject({ ok: false, error: { code: "network", retryable: true } });
    const html = vi.fn(async () => new Response("<html>", { status: 502 })) as unknown as typeof fetch;
    expect(await getJson("/x", schema, html)).toMatchObject({ ok: false, error: { code: "internal" } });
    expect(await getJson("/x", schema, respondWith(404, {}))).toMatchObject({ ok: false, error: { code: "network" } });
    expect(await getJson("/x", schema, respondWith(200, { data: { n: "1" } }))).toMatchObject({ ok: false, error: { code: "internal" } });
  });
});
