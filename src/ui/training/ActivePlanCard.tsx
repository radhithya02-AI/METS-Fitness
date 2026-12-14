"use client";

import { Check, Moon, Play } from "lucide-react";
import type { Stored } from "@/domain/entities";
import { planDayOn, type PlanDay } from "@/domain/training/plan";
import { adherence, weekProgress } from "@/domain/training/progress";
import { addDays } from "@/domain/time";
import { Button } from "../components/form";
import { Meter, stagger } from "../components/metric";
import { fmt, formatDay } from "../forms";
import { repsLabel } from "./plan-session";
import type { NextTarget } from "@/domain/coaching/overload";
import { displayWeight, type UnitSystem } from "@/domain/units";
import { TrendingUp } from "lucide-react";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** The next scheduled day after `date`, within a week. */
function nextSession(plan: Stored<"plans">, date: string): { day: PlanDay; localDate: string } | null {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(date, i);
    const day = planDayOn(plan, d);
    if (day) return { day, localDate: d };
  }
  return null;
}

type Props = {
  plan: Stored<"plans">;
  /** The day shown on the Training screen. */
  date: string;
  today: string;
  workouts: readonly Stored<"workouts">[];
  /** Overload autopilot: next weight and reps per exercise name. */
  progression: ReadonlyMap<string, NextTarget>;
  units: UnitSystem;
  starting: boolean;
  onStart: (day: PlanDay) => void;
  onEdit: () => void;
  onChange: () => void;
};

/** The active split on the Training screen: this week, the session for the chosen day, and adherence. */
export function ActivePlanCard({ plan, date, today, workouts, progression, units, starting, onStart, onEdit, onChange }: Props) {
  const week = weekProgress(plan, workouts, today);
  const adh = adherence(plan, workouts, today, 4);
  const day = planDayOn(plan, date);
  const loggedOnDate = workouts.some((w) => w.localDate === date && w.status === "completed");
  const next = day ? null : nextSession(plan, date);

  return (
    <section className="card rise @container overflow-hidden p-5" aria-labelledby="plan-title">
      <div className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-accent/10 blur-3xl" aria-hidden="true" />
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Your split · {plan.mode === "coach" ? "coach plan" : "your plan"}</p>
          <h2 id="plan-title" className="mt-1 font-display text-3xl leading-none">
            {plan.splitName}
          </h2>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onEdit}>
            Edit plan
          </Button>
          <Button variant="ghost" onClick={onChange}>
            Change split
          </Button>
        </div>
      </div>

      <ol className="relative mt-5 grid grid-cols-7 gap-1.5" aria-label="This week">
        {week.days.map((d, i) => (
          <li
            key={d.localDate}
            style={stagger(i)}
            className={`rise flex min-h-16 flex-col items-center justify-between rounded-2xl border px-0.5 py-2 text-center ${d.isToday ? "border-accent" : "border-line"} ${d.key ? "bg-surface-2" : ""}`}
            aria-label={`${WEEKDAYS[i]}: ${d.name ?? "rest"}${d.done ? ", done" : ""}`}
          >
            <span className={`eyebrow ${d.isToday ? "text-accent" : ""}`}>{WEEKDAYS[i]}</span>
            {d.done ? (
              <span className="grid size-6 place-items-center rounded-full bg-accent text-on-accent">
                <Check className="size-3.5" aria-hidden="true" />
              </span>
            ) : d.key ? (
              <span className={`font-mono text-2xs font-semibold ${d.isPast ? "text-danger" : "text-ink"}`}>{d.key}</span>
            ) : (
              <Moon className="size-3.5 text-muted" aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>

      <div className="relative mt-5 grid gap-5 @2xl:grid-cols-[3fr_2fr]">
        <div>
          {day ? (
            <>
              <p className="eyebrow">{date === today ? "Today" : formatDay(date, today)}</p>
              <h3 className="mt-1 text-xl font-bold">{day.name}</h3>
              {day.exercises.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No exercises on this day yet. Edit the plan to add them.</p>
              ) : (
                <ol className="mt-3 divide-y divide-line text-sm">
                  {day.exercises.map((e, i) => {
                    const next = progression.get(e.name);
                    const w = next && next.weightKg > 0 ? displayWeight(next.weightKg, units) : null;
                    return (
                      <li key={i} className="py-2">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-medium">{e.name}</span>
                          <span className="shrink-0 font-mono text-xs text-muted">
                            {e.sets} × {repsLabel(e)}
                          </span>
                        </div>
                        {next && (
                          <p className={`mt-0.5 flex items-center gap-1.5 text-xs ${next.action === "add_load" ? "text-accent" : next.action === "deload" ? "text-carbs" : "text-trend"}`} title={next.reason}>
                            <TrendingUp className="size-3.5" aria-hidden="true" />
                            Next: {w ? `${fmt(w.value)} ${w.unit} × ` : ""}
                            {next.reps}
                            <span className="text-muted">· {next.reason}</span>
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
              <Button variant="primary" className="mt-4 w-full sm:w-auto" disabled={starting || day.exercises.length === 0} onClick={() => onStart(day)}>
                <Play className="size-4" aria-hidden="true" />
                {starting ? "Setting up…" : loggedOnDate ? "Log another session" : "Start this session"}
              </Button>
            </>
          ) : (
            <>
              <p className="eyebrow">{date === today ? "Today" : formatDay(date, today)}</p>
              <h3 className="mt-1 text-xl font-bold">Rest day</h3>
              <p className="mt-1 text-sm text-muted">Recovery is part of the plan. Muscles grow between sessions.</p>
              {next && (
                <p className="mt-3 text-sm">
                  Next: <span className="font-semibold">{next.day.name}</span> on {formatDay(next.localDate, today)}
                </p>
              )}
            </>
          )}
        </div>
        <dl className="grid grid-cols-2 content-start gap-4 @2xl:grid-cols-1">
          <div>
            <dt className="eyebrow">This week</dt>
            <dd className="font-numeric mt-1 text-3xl leading-none">
              {week.completed}
              <span className="unit ml-1 text-sm">/ {week.planned} sessions</span>
            </dd>
            <Meter className="mt-2 h-1.5" share={week.planned ? week.completed / week.planned : 0} color="var(--color-accent)" />
          </div>
          <div>
            <dt className="eyebrow">Adherence, 4 weeks</dt>
            <dd className="font-numeric mt-1 text-3xl leading-none">
              {adh.pct === null ? "–" : adh.pct}
              {adh.pct !== null && <span className="unit ml-0.5 text-sm">%</span>}
            </dd>
            <p className="mt-1 text-xs text-muted">
              {adh.done} of {adh.planned} planned sessions
            </p>
          </div>
        </dl>
      </div>
    </section>
  );
}
