"use client";

import { useEffect, useRef, useState } from "react";

export const prefersReducedMotion = () => typeof window === "undefined" || !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts from the previous value to `target` with an ease-out; jumps straight there under reduced motion. */
export function useCountUp(target: number, durationMs = 900): number {
  // Values render after a client fetch, so reading the media query during the first render is safe.
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : 0));
  // The value on screen, so a new target mid-count carries on from there instead of jumping.
  const shown = useRef(value);
  useEffect(() => {
    const start = shown.current;
    const show = (v: number) => setValue((shown.current = v));
    if (prefersReducedMotion() || start === target) return show(target);
    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / durationMs);
      show(start + (target - start) * (1 - Math.pow(1 - p, 4)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);
  return value;
}
