// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { profile, weight } from "@/test/fixtures";
import { useProfile } from "./use-profile";
import { useSave } from "./use-save";
import { useToday } from "./use-today";

const server = { userId: "0190f0a0-0000-7000-8000-000000000001", version: 1, createdAt: "2026-12-12T00:00:00Z", updatedAt: "2026-12-12T00:00:00Z", deletedAt: null };
const stubFetch = (status: number, body: unknown) => {
  const f = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", f);
  return f;
};
afterEach(() => vi.unstubAllGlobals());

describe("useSave", () => {
  const w = weight("2026-12-12", 80);

  it("shows field errors without calling the server when the value is invalid", async () => {
    const f = stubFetch(201, {});
    const { result } = renderHook(() => useSave("weights"));
    await act(async () => void (await result.current.save({ ...w, weightKg: undefined })));
    expect(f).not.toHaveBeenCalled();
    expect(result.current.fieldError("weightKg")).toEqual(["Required."]);
    act(() => result.current.clearError());
    expect(result.current.error).toBeNull();
  });

  it("creates without a version and updates with one", async () => {
    const f = stubFetch(200, { data: { ...w, ...server } });
    const { result } = renderHook(() => useSave("weights"));
    let r: Awaited<ReturnType<typeof result.current.save>> | undefined;
    await act(async () => void (r = await result.current.save(w)));
    expect(r).toMatchObject({ ok: true, value: { data: { id: w.id } } });
    expect(f.mock.calls[0]).toEqual(["/api/v1/weights", expect.objectContaining({ method: "POST" })]);
    await act(async () => void (await result.current.save(w, 1)));
    expect(f.mock.calls[1]).toEqual([`/api/v1/weights/${w.id}`, expect.objectContaining({ method: "PATCH" })]);
    expect(result.current).toMatchObject({ saving: false, error: null });
  });

  it("keeps the server's error, e.g. a stale version", async () => {
    stubFetch(409, { error: { code: "conflict", message: "Changed on another device.", retryable: false } });
    const { result } = renderHook(() => useSave("weights"));
    await act(async () => void (await result.current.save(w, 1)));
    expect(result.current.error).toMatchObject({ code: "conflict" });
  });

  it("removes with the stored version", async () => {
    const f = stubFetch(200, { data: { ...w, ...server, version: 2 } });
    const { result } = renderHook(() => useSave("weights"));
    let ok = false;
    await act(async () => void (ok = await result.current.remove({ id: w.id, version: 1 })));
    expect(ok).toBe(true);
    expect(f.mock.calls[0]![0]).toBe(`/api/v1/weights/${w.id}?version=1`);
    stubFetch(404, { error: { code: "not_found", message: "Gone", retryable: false } });
    await act(async () => void (ok = await result.current.remove({ id: w.id, version: 1 })));
    expect(ok).toBe(false);
    expect(result.current.error).toMatchObject({ code: "not_found" });
  });
});

describe("useToday", () => {
  it("gives today's date on this device after mount", async () => {
    const { result } = renderHook(() => useToday());
    await waitFor(() => expect(result.current).toMatch(/^\d{4}-\d{2}-\d{2}$/));
  });
});

describe("useProfile", () => {
  it("gives the profile, or null before setup", async () => {
    const p = profile();
    stubFetch(200, { data: [{ ...p, ...server }] });
    const { result } = renderHook(() => useProfile());
    await waitFor(() => expect(result.current.state).toMatchObject({ status: "success", data: { id: p.id } }));
    stubFetch(200, { data: [] });
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.state).toEqual({ status: "success", data: null }));
    stubFetch(401, { error: { code: "unauthorized", message: "Please sign in.", retryable: false } });
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.state).toMatchObject({ status: "error", error: { code: "unauthorized" } }));
  });
});
