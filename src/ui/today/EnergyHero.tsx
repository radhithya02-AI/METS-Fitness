"use client";

import Link from "next/link";
import type { DaySummary } from "@/domain/summary";
import { buttonClass } from "../components/form";
import { HueDot, Meter } from "../components/metric";
import { Skeleton } from "../components/states";
import { fmt } from "../forms";
import { hueColor, MACROS, progressOf } from "../macros";
import { CountUp } from "../motion/CountUp";
import { EnergyCore } from "../three/EnergyCore";

type Nutrition = DaySummary["nutrition"];

/** The big number: kcal left (or over) against the target, or kcal eaten when there is no target. */
function Headline({ n }: { n: Nutrition }) {
  const left = n.target ? n.remainingKcal : null;
  const over = left !== null && left < 0;
  return (
    <>
      <p className="font-numeric text-6xl leading-none sm:text-7xl" style={{ color: over ? "var(--color-danger)" : undefined }}>
        <CountUp value={left === null ? n.totals.kcal : Math.abs(left)} />
        <span className="unit ml-2 text-lg">{left === null ? "kcal eaten" : over ? "kcal over" : "kcal left"}</span>
      </p>
      {n.target ? (
        <p className="mt-2 font-mono text-xs text-muted">
          {fmt(n.totals.kcal, 0)} eaten · {fmt(n.target.kcal, 0)} target
        </p>
      ) : (
        <p className="mt-2 text-sm text-muted">No target yet. Set one under More to see what's left.</p>
      )}
    </>
  );
}

/** The Today hero: the 3D core shows the day's four rings, and the same numbers sit beside it as text. */
export function EnergyHero({ n }: { n: Nutrition | null }) {
  const rings = MACROS.map((m) => ({ hue: m.hue, progress: n ? progressOf(n.totals[m.key], n.target?.[m.key]) : 0 }));
  return (
    <section className="card rise @container overflow-hidden p-5 sm:col-span-2 sm:p-6 lg:p-8 xl:col-span-4" aria-busy={n === null}>
      <div className="grid items-center gap-4 @2xl:grid-cols-[minmax(0,24rem)_1fr] @2xl:gap-10">
        <EnergyCore rings={rings} energy={rings[0]!.progress} className="mx-auto max-w-[18rem] @md:max-w-[22rem] @2xl:max-w-none" />
        <div>
          <h2 className="eyebrow mb-3 flex items-center gap-2">
            <HueDot color={hueColor("kcal")} className="size-2" />
            Energy today
          </h2>
          {n === null ? (
            <Skeleton />
          ) : !n.logged ? (
            <>
              <p className="font-display text-3xl leading-tight sm:text-4xl">Nothing logged yet.</p>
              <p className="mt-2 text-sm text-muted">Log a meal and the rings start filling.</p>
              <Link href="/nutrition" className={`mt-5 ${buttonClass("primary")}`}>
                Log a meal
              </Link>
            </>
          ) : (
            <>
              <Headline n={n} />
              <ul className="mt-7 grid grid-cols-3 gap-x-4 sm:gap-x-5">
                {MACROS.slice(1).map((m, i) => {
                  const target = n.target?.[m.key];
                  return (
                    <li key={m.key}>
                      <p className="eyebrow flex items-center gap-1.5">
                        <HueDot color={hueColor(m.hue)} />
                        {m.label}
                      </p>
                      <p className="font-numeric mt-1 text-2xl">
                        <CountUp value={n.totals[m.key]} digits={1} />
                        <span className="unit ml-0.5 text-xs">{m.unit}</span>
                      </p>
                      {target !== undefined && (
                        <>
                          <p className="font-mono text-2xs text-muted">
                            of {fmt(target, 0)} {m.unit}
                          </p>
                          <Meter className="mt-2 h-1" share={progressOf(n.totals[m.key], target)} color={hueColor(m.hue)} index={i} />
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
