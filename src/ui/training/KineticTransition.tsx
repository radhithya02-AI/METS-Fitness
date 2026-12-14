"use client";

import { useEffect, useRef, type CSSProperties } from "react";

/** How long the full sequence plays before handing over to the next step. */
const DURATION_MS = 2800;
const REDUCED_MS = 900;
const RAYS = 48;
const RAY_COLORS = ["var(--vivid-spark)", "var(--color-trend)", "var(--vivid-kcal)", "var(--vivid-protein)", "var(--vivid-carbs)", "var(--vivid-fat)"];

const v = (vars: Record<string, string | number>) => vars as CSSProperties;

/**
 * "Entering a new world of fitness": a full-screen warp when a split is chosen. Light streaks race out
 * from the centre, shock rings expand, and the split's name assembles letter by letter over the week it
 * sets up. Pure CSS and SVG on the compositor (transform, opacity, dash offset), so it stays smooth on
 * phones. Reduced motion gets a short cross-fade with the same text. Tap, Escape or Skip ends it early.
 */
export function KineticTransition({ title, schedule, onDone }: { title: string; schedule: readonly (string | null)[]; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  const skip = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => done.current(), reduced ? REDUCED_MS : DURATION_MS);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && done.current();
    window.addEventListener("keydown", onKey);
    skip.current?.focus({ preventScroll: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const words = title.split(/\s+/);
  const offsets = words.map((_, w) => words.slice(0, w).reduce((n, x) => n + x.length, 0));
  return (
    <div role="dialog" aria-modal="true" aria-label={`Entering ${title}`} className="warp fixed inset-0 z-50 grid place-items-center overflow-hidden bg-canvas" onClick={() => done.current()}>
      <svg className="warp-rays absolute inset-0 size-full" viewBox="-500 -500 1000 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {Array.from({ length: RAYS }, (_, i) => {
          const a = (i / RAYS) * Math.PI * 2 + (i % 3) * 0.04;
          const r = 720;
          return (
            <line
              key={i}
              className="warp-ray"
              x1={0}
              y1={0}
              x2={Math.cos(a) * r}
              y2={Math.sin(a) * r}
              stroke={RAY_COLORS[i % RAY_COLORS.length]}
              strokeWidth={i % 4 === 0 ? 3 : 1.4}
              strokeLinecap="round"
              style={v({ "--d": `${(i * 37) % 600}ms`, "--t": `${900 + ((i * 53) % 500)}ms` })}
            />
          );
        })}
        {[0, 1, 2].map((i) => (
          <circle key={i} className="warp-ring" r={120} fill="none" stroke="var(--color-accent)" strokeWidth={2} style={v({ "--d": `${250 + i * 260}ms` })} />
        ))}
      </svg>
      <div className="warp-core absolute size-40 rounded-full" aria-hidden="true" />

      <div className="relative z-10 px-6 text-center">
        <p className="warp-eyebrow eyebrow text-accent">Entering a new world of fitness</p>
        <h2 className="mt-3 font-display text-[clamp(2.5rem,11vw,6rem)] leading-[0.95]" aria-hidden="true">
          {words.map((word, w) => (
            // Letters animate one by one, but a word never breaks across lines.
            <span key={w} className="inline-block whitespace-nowrap">
              {[...word].map((ch, i) => (
                <span key={i} className="warp-letter inline-block" style={v({ "--i": offsets[w]! + i })}>
                  {ch}
                </span>
              ))}
              {w < words.length - 1 && "\u00a0"}
            </span>
          ))}
        </h2>
        <ol className="mt-8 flex justify-center gap-1.5 sm:gap-2" aria-label="Your week">
          {schedule.map((k, i) => (
            <li
              key={i}
              className={`warp-chip grid h-10 w-9 place-items-center rounded-xl border font-mono text-2xs sm:h-12 sm:w-11 ${k ? "border-accent bg-accent text-on-accent" : "border-line text-muted"}`}
              style={v({ "--i": i })}
            >
              {"MTWTFSS"[i]}
            </li>
          ))}
        </ol>
      </div>

      <button ref={skip} type="button" className="warp-skip eyebrow absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] rounded-full border border-line px-4 py-2 hover:text-ink" onClick={() => done.current()}>
        Skip
      </button>
    </div>
  );
}
