"use client";

import { useEffect, useState } from "react";
import { daySummarySchema, type DaySummary } from "@/domain/summary";
import { toLocalDate } from "@/domain/time";
import { getJson } from "../api-client";
import { AsyncCard, ErrorState, PageHeader } from "../components/states";
import { useRequest } from "../use-request";

const loadDay = (date: string) => getJson(`/api/v1/day/${date}`, daySummarySchema);

function Stat({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div>
      <p className="text-2xl font-semibold tabular-nums">
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-muted">{unit}</span>}
      </p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });

/** Today: one request for the day summary. A failed request shows one alert; each card handles loading and empty. */
export function TodayView() {
  const [date, setDate] = useState<string | null>(null);
  useEffect(() => setDate(toLocalDate(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone)), []);
  const { state, reload } = useRequest(date, loadDay);

  return (
    <>
      <PageHeader title="Today" subtitle={date ?? undefined} />
      {state.status === "error" ? (
        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <ErrorState error={state.error} onRetry={reload} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AsyncCard state={state} title="Nutrition" isEmpty={(d: DaySummary) => !d.nutrition.logged} emptyText="No meals logged yet today.">
            {({ nutrition: n }) => (
              <div className="grid grid-cols-2 gap-3 @xs:grid-cols-4">
                <Stat value={fmt(n.totals.kcal)} unit="kcal" label={n.target ? `of ${fmt(n.target.kcal)}` : "eaten"} />
                <Stat value={fmt(n.totals.proteinG)} unit="g" label="protein" />
                <Stat value={fmt(n.totals.carbsG)} unit="g" label="carbs" />
                <Stat value={fmt(n.totals.fatG)} unit="g" label="fat" />
              </div>
            )}
          </AsyncCard>
          <AsyncCard state={state} title="Training" isEmpty={(d: DaySummary) => d.training.sessions === 0} emptyText="No workouts logged yet today.">
            {({ training: t }) => (
              <div className="grid grid-cols-2 gap-3">
                <Stat value={String(t.completedSets)} label="working sets" />
                <Stat value={fmt(t.volumeKg)} unit="kg" label="volume" />
              </div>
            )}
          </AsyncCard>
          <AsyncCard state={state} title="Weight" isEmpty={(d: DaySummary) => d.weight.kg === null && d.weight.trendKg === null} emptyText="No weigh-ins this week.">
            {({ weight: w }) => (
              <div className="grid grid-cols-2 gap-3">
                <Stat value={w.kg === null ? "–" : fmt(w.kg)} unit={w.kg === null ? undefined : "kg"} label="today" />
                <Stat value={w.trendKg === null ? "–" : fmt(w.trendKg)} unit="kg" label="7-day trend" />
              </div>
            )}
          </AsyncCard>
          <AsyncCard state={state} title="Habits" isEmpty={(d: DaySummary) => d.habits.length === 0} emptyText="No habits set up yet.">
            {({ habits }) => (
              <ul className="space-y-2 text-sm">
                {habits.map((h) => (
                  <li key={h.habitId} className="flex min-h-11 items-center justify-between gap-2">
                    <span className={h.due ? "" : "text-muted"}>{h.name}</span>
                    <span className={h.complete ? "text-accent" : "text-muted"}>{h.complete ? "Done" : fmt(h.value)}</span>
                  </li>
                ))}
              </ul>
            )}
          </AsyncCard>
        </div>
      )}
    </>
  );
}
