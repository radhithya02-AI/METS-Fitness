"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { Stored } from "@/domain/entities";
import type { Result } from "@/domain/result";
import { ok } from "@/domain/result";
import { addDays } from "@/domain/time";
import { activePlan, weekStart } from "@/domain/training/plan";
import { adherence, alignment, volumeTrendPct, weekProgress, weeklyVolume, type Alignment } from "@/domain/training/progress";
import { displayWeight, unitLabels, type UnitSystem } from "@/domain/units";
import { api } from "../api-client";
import { buttonClass, Card } from "../components/form";
import { HueDot, Meter, stagger } from "../components/metric";
import { ErrorState } from "../components/states";
import { fmt, formatDay } from "../forms";
import { useRequest } from "../use-request";

const WEEKS = 8;
const WINDOW_DAYS = 14;

type Data = { plans: Stored<"plans">[]; workouts: Stored<"workouts">[]; meals: Stored<"meals">[]; weights: Stored<"weights">[]; targets: Stored<"targets">[] };

/** Everything the alignment needs in one request state: 8 weeks of workouts, 2 weeks of meals and weigh-ins. */
async function load(today: string): Promise<Result<Data>> {
  const from = addDays(weekStart(today), -7 * (WEEKS - 1));
  const recent = { from: addDays(today, -(WINDOW_DAYS - 1)), to: today };
  const [plans, workouts, meals, weights, targets] = await Promise.all([api.plans.list(), api.workouts.list({ from, to: today }), api.meals.list(recent), api.weights.list(recent), api.targets.list()]);
  for (const r of [plans, workouts, meals, weights, targets]) if (!r.ok) return r;
  return ok({ plans: plans.ok ? plans.value : [], workouts: workouts.ok ? workouts.value : [], meals: meals.ok ? meals.value : [], weights: weights.ok ? weights.value : [], targets: targets.ok ? targets.value : [] });
}

const PACE: Record<Alignment["pace"], { label: string; tone: string }> = {
  on_pace: { label: "On pace", tone: "text-accent" },
  too_fast: { label: "Faster than planned", tone: "text-carbs" },
  too_slow: { label: "Slower than planned", tone: "text-carbs" },
  wrong_way: { label: "Moving the wrong way", tone: "text-danger" },
  unknown: { label: "Needs weigh-ins 6+ days apart", tone: "text-muted" },
};

function Stat({ label, children, index }: { label: string; children: React.ReactNode; index: number }) {
  return (
    <div className="rise rounded-2xl bg-surface-2/60 p-4" style={stagger(index)}>
      <p className="eyebrow mb-2">{label}</p>
      {children}
    </div>
  );
}

const signed = (n: number, d = 2) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n), d)}`;

/**
 * Progress lined up with the plan: sessions done against the active split, weekly volume, and whether
 * eating and body weight match the targets and goal pace.
 */
export function PlanAlignment({ today, units, goalRateKgPerWeek }: { today: string; units: UnitSystem; goalRateKgPerWeek: number }) {
  const req = useRequest(today, load);
  if (req.state.status === "error") {
    return (
      <Card title="Coaching alignment">
        <ErrorState error={req.state.error} onRetry={req.reload} />
      </Card>
    );
  }
  if (req.state.status !== "success") return <div className="h-64 skeleton rounded-3xl" aria-busy="true" aria-label="Loading alignment" />;
  const { plans, workouts, meals, weights, targets } = req.state.data;
  const plan = activePlan(plans);
  const vol = weeklyVolume(workouts, today, WEEKS);
  const trend = volumeTrendPct(vol);
  const maxVol = Math.max(1, ...vol.map((w) => w.volumeKg));
  const a = alignment({ profile: { goalRateKgPerWeek }, targets, meals, weights, today, days: WINDOW_DAYS });
  const adh = plan && adherence(plan, workouts, today, 4);
  const week = plan && weekProgress(plan, workouts, today);
  const w = unitLabels(units).weight;
  const perWeek = (kg: number) => signed(displayWeight(Math.abs(kg), units).value * Math.sign(kg));

  return (
    <Card title="Coaching alignment" actions={plan ? <span className="eyebrow">{plan.splitName}</span> : undefined}>
      <div className="grid gap-3 @2xl:grid-cols-2">
        <Stat label="Split adherence, 4 weeks" index={0}>
          {plan && adh && week ? (
            <>
              <p className="font-numeric text-4xl leading-none">
                {adh.pct === null ? "–" : adh.pct}
                {adh.pct !== null && <span className="unit ml-0.5 text-base">%</span>}
              </p>
              <p className="mt-1 text-xs text-muted">
                {adh.done} of {adh.planned} sessions · this week {week.completed}/{week.planned}
              </p>
              <ol className="mt-3 flex h-16 gap-2" aria-label="Sessions per week">
                {adh.weeks.map((x, i) => (
                  <li key={x.weekStart} className="flex h-full flex-1 flex-col items-center gap-1" aria-label={`Week of ${formatDay(x.weekStart, today)}: ${x.done} of ${x.planned}`}>
                    <div className="relative w-full flex-1 overflow-hidden rounded-lg border border-line">
                      <div className="grow-y absolute inset-x-0 bottom-0 rounded-md bg-accent" style={{ ...stagger(i), height: `${x.planned ? (x.done / x.planned) * 100 : 0}%` }} />
                    </div>
                    <span className="font-mono text-[0.625rem] text-muted">
                      {x.done}/{x.planned}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">Choose a split to track sessions against a plan.</p>
              <Link href="/training" className={`${buttonClass("primary")} mt-3`}>
                Find my split
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </>
          )}
        </Stat>

        <Stat label={`Weekly volume, ${WEEKS} weeks`} index={1}>
          <p className="font-numeric text-4xl leading-none">
            {fmt(displayWeight(vol.at(-2)!.volumeKg, units).value, 0)}
            <span className="unit ml-1 text-base">{w} last week</span>
          </p>
          <p className="mt-1 text-xs text-muted">{trend === null ? "Log a few weeks of lifts to see a trend." : `${signed(trend, 0)}% over the last 2 full weeks against the 2 before. This week so far: ${fmt(displayWeight(vol.at(-1)!.volumeKg, units).value, 0)} ${w}.`}</p>
          <ol className="mt-3 flex h-16 items-end gap-1.5" aria-label="Volume per week">
            {vol.map((x, i) => (
              <li key={x.weekStart} className="flex h-full flex-1 items-end" aria-label={`Week of ${formatDay(x.weekStart, today)}: ${fmt(displayWeight(x.volumeKg, units).value, 0)} ${w}, ${x.workingSets} sets`}>
                <div className="grow-y w-full rounded-md" style={{ ...stagger(i), height: `${Math.max(4, (x.volumeKg / maxVol) * 100)}%`, background: i === vol.length - 1 ? "var(--color-accent)" : "var(--color-trend)", opacity: x.volumeKg ? 1 : 0.25 }} />
              </li>
            ))}
          </ol>
        </Stat>

        <Stat label={`Body weight vs goal, ${WINDOW_DAYS} days`} index={2}>
          <p className="font-numeric text-4xl leading-none">
            {a.weightKgPerWeek === null ? "–" : perWeek(a.weightKgPerWeek)}
            <span className="unit ml-1 text-base">{w}/week</span>
          </p>
          <p className="mt-1 text-xs text-muted">Goal {goalRateKgPerWeek === 0 ? "hold steady" : `${perWeek(goalRateKgPerWeek)} ${w}/week`}</p>
          <p className={`mt-3 text-sm font-semibold ${PACE[a.pace].tone}`}>{PACE[a.pace].label}</p>
        </Stat>

        <Stat label={`Eating vs targets, ${WINDOW_DAYS} days`} index={3}>
          {a.target && a.loggedDays > 0 ? (
            <div className="space-y-3">
              {(
                [
                  ["Calories", a.avgKcal!, a.target.kcal, "kcal", "var(--color-kcal)", a.kcalPct!],
                  ["Protein", a.avgProteinG!, a.target.proteinG, "g", "var(--color-protein)", a.proteinPct!],
                ] as const
              ).map(([label, avg, target, unit, color, pct], i) => (
                <div key={label}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="eyebrow flex items-center gap-1.5">
                      <HueDot color={color} />
                      {label}
                    </span>
                    <span className="font-numeric text-lg">
                      {fmt(avg, 0)}
                      <span className="unit ml-1 text-xs">
                        / {fmt(target, 0)} {unit} · {pct}%
                      </span>
                    </span>
                  </div>
                  <Meter className="mt-1.5 h-1.5" share={avg / target} color={color} index={i} />
                </div>
              ))}
              <p className="text-xs text-muted">Average of {a.loggedDays} logged day{a.loggedDays === 1 ? "" : "s"}.</p>
            </div>
          ) : (
            <p className="text-sm text-muted">{a.target ? "Log meals to compare with your targets." : "Set targets under More to compare."}</p>
          )}
        </Stat>
      </div>
    </Card>
  );
}
