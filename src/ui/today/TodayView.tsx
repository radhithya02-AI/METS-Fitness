"use client";

import { daySummarySchema, type DaySummary } from "@/domain/summary";
import { displayWeight } from "@/domain/units";
import { getJson } from "../api-client";
import { fmt } from "../forms";
import { AsyncCard, ErrorState, PageHeader } from "../components/states";
import { useRequest } from "../use-request";
import { useProfile } from "../use-profile";
import { useToday } from "../use-today";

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

/** Today: one request for the day summary. A failed request shows one alert; each card handles loading and empty. */
export function TodayView() {
  const date = useToday();
  const { state, reload } = useRequest(date, loadDay);
  const profile = useProfile();
  const units = profile.state.status === "success" && profile.state.data ? profile.state.data.unitSystem : "metric";
  const weight = (kg: number | null) => {
    if (kg === null) return { value: "–" };
    const shown = displayWeight(kg, units);
    return { value: fmt(shown.value), unit: shown.unit };
  };

  return (
    <>
      <PageHeader title="Today" subtitle={date ?? undefined} />
      {state.status === "error" ? (
        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <ErrorState error={state.error} onRetry={reload} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AsyncCard state={state} title="Nutrition" href="/nutrition" isEmpty={(d: DaySummary) => !d.nutrition.logged} emptyText="No meals logged yet today.">
            {({ nutrition: n }) => (
              <div className="grid grid-cols-2 gap-3 @xs:grid-cols-4">
                <Stat value={fmt(n.totals.kcal)} unit="kcal" label={n.target ? `of ${fmt(n.target.kcal)}` : "eaten"} />
                <Stat value={fmt(n.totals.proteinG)} unit="g" label="protein" />
                <Stat value={fmt(n.totals.carbsG)} unit="g" label="carbs" />
                <Stat value={fmt(n.totals.fatG)} unit="g" label="fat" />
              </div>
            )}
          </AsyncCard>
          <AsyncCard state={state} title="Training" href="/training" isEmpty={(d: DaySummary) => d.training.sessions === 0} emptyText="No workouts logged yet today.">
            {({ training: t }) => (
              <div className="grid grid-cols-2 gap-3">
                <Stat value={String(t.completedSets)} label="working sets" />
                <Stat {...weight(t.volumeKg)} label="volume" />
              </div>
            )}
          </AsyncCard>
          <AsyncCard state={state} title="Weight" href="/progress" isEmpty={(d: DaySummary) => d.weight.kg === null && d.weight.trendKg === null} emptyText="No weigh-ins this week.">
            {({ weight: w }) => (
              <div className="grid grid-cols-2 gap-3">
                <Stat {...weight(w.kg)} label="today" />
                <Stat {...weight(w.trendKg)} label="7-day trend" />
              </div>
            )}
          </AsyncCard>
          <AsyncCard state={state} title="Habits" href="/progress" isEmpty={(d: DaySummary) => d.habits.length === 0} emptyText="No habits set up yet.">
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
