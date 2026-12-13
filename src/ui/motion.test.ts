// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fmt } from "./forms";
import { hueColor, MACROS, progressOf } from "./macros";
import { prefersReducedMotion, useCountUp } from "./motion/use-count-up";

const mockMotion = (reduce: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches: reduce && q.includes("reduce") }));

afterEach(() => vi.unstubAllGlobals());

describe("useCountUp", () => {
  it("jumps straight to the value when reduced motion is on", () => {
    mockMotion(true);
    expect(prefersReducedMotion()).toBe(true);
    const { result, rerender } = renderHook(({ v }) => useCountUp(v), { initialProps: { v: 1290 } });
    expect(result.current).toBe(1290);
    rerender({ v: 1500 });
    expect(result.current).toBe(1500);
  });

  it("counts up from zero and lands exactly on the value", () => {
    mockMotion(false);
    let now = 0;
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const { result } = renderHook(() => useCountUp(1000, 100));
    expect(result.current).toBe(0);
    const step = (t: number) => act(() => { now = t; frames.shift()?.(t); });
    step(50);
    expect(result.current).toBeGreaterThan(0);
    expect(result.current).toBeLessThan(1000);
    step(100);
    expect(result.current).toBe(1000);
    expect(frames).toHaveLength(0);
  });
});

describe("macros", () => {
  it("lists calories first, each with its own hue", () => {
    expect(MACROS.map((m) => m.key)).toEqual(["kcal", "proteinG", "carbsG", "fatG"]);
    expect(new Set(MACROS.map((m) => hueColor(m.hue))).size).toBe(4);
  });
  it("formats with a reused formatter per precision", () => {
    expect(fmt(1234.56)).toBe((1234.6).toLocaleString());
    expect(fmt(1234.56, 0)).toBe((1235).toLocaleString());
  });
  it("reads progress against a target, and 0 without one", () => {
    expect(progressOf(110, 220)).toBe(0.5);
    expect(progressOf(300, 150)).toBe(2);
    expect(progressOf(50, undefined)).toBe(0);
    expect(progressOf(50, 0)).toBe(0);
  });
});
