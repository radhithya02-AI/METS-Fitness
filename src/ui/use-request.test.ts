// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fail, ok, type Result } from "@/domain/result";
import { useRequest } from "./use-request";

/** A load function whose responses the test resolves by hand, in any order. */
function deferredLoad() {
  const pending = new Map<string, (r: Result<string>) => void>();
  const load = vi.fn((key: string) => new Promise<Result<string>>((resolve) => pending.set(key, resolve)));
  return { load, resolve: (key: string, r: Result<string>) => act(async () => pending.get(key)!(r)) };
}

describe("useRequest", () => {
  it("goes from loading to success", async () => {
    const { load, resolve } = deferredLoad();
    const { result } = renderHook(() => useRequest("a", load));
    expect(result.current.state).toEqual({ status: "loading" });
    await resolve("a", ok("A"));
    expect(result.current.state).toEqual({ status: "success", data: "A" });
    expect(load).toHaveBeenCalledWith("a");
  });

  it("shows errors from the result", async () => {
    const { result } = renderHook(() => useRequest("a", async () => fail<string>("network", "Offline")));
    await waitFor(() => expect(result.current.state).toMatchObject({ status: "error", error: { code: "network", retryable: true } }));
  });

  it("turns a thrown load into an error instead of loading forever", async () => {
    const { result } = renderHook(() => useRequest("a", async (): Promise<Result<string>> => { throw new Error("boom"); }));
    await waitFor(() => expect(result.current.state).toMatchObject({ status: "error", error: { code: "internal" } }));
  });

  it("waits while the key is null", () => {
    const load = vi.fn(async () => ok("x"));
    const { result } = renderHook(() => useRequest(null, load));
    expect(load).not.toHaveBeenCalled();
    expect(result.current.state.status).toBe("loading");
  });

  it("reload runs the same request again and shows loading meanwhile", async () => {
    const { load, resolve } = deferredLoad();
    const { result } = renderHook(() => useRequest("a", load));
    await resolve("a", fail("network", "Offline"));
    act(() => result.current.reload());
    expect(result.current.state).toEqual({ status: "loading" });
    expect(load).toHaveBeenCalledTimes(2);
    await resolve("a", ok("A"));
    expect(result.current.state).toEqual({ status: "success", data: "A" });
  });

  it("ignores a late response for a previous key", async () => {
    const { load, resolve } = deferredLoad();
    const { result, rerender } = renderHook(({ k }) => useRequest(k, load), { initialProps: { k: "old" } });
    rerender({ k: "new" });
    await resolve("new", ok("NEW"));
    await resolve("old", ok("OLD"));
    expect(result.current.state).toEqual({ status: "success", data: "NEW" });
  });

  it("does not update after unmount", async () => {
    const { load, resolve } = deferredLoad();
    const { result, unmount } = renderHook(() => useRequest("a", load));
    unmount();
    await resolve("a", ok("A"));
    expect(result.current.state).toEqual({ status: "loading" });
  });
});
