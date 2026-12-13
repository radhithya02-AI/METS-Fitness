"use client";

import { useEffect } from "react";

/**
 * Feeds the pointer position to the `.lift` card under it (as --mx/--my) for the hover spotlight. One passive
 * listener for the whole app, only on devices with a fine pointer, and at most one write per frame.
 */
export function Spotlight() {
  useEffect(() => {
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
    let frame = 0;
    let last: PointerEvent | null = null;
    const apply = () => {
      frame = 0;
      const card = (last?.target as Element | null)?.closest?.<HTMLElement>(".lift");
      if (!card || !last) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${last.clientX - r.left}px`);
      card.style.setProperty("--my", `${last.clientY - r.top}px`);
    };
    const move = (e: PointerEvent) => {
      last = e;
      frame ||= requestAnimationFrame(apply);
    };
    document.addEventListener("pointermove", move, { passive: true });
    return () => {
      document.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
