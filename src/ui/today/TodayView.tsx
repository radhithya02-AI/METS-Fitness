"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { daySummarySchema, type DaySummary } from "@/domain/summary";
import { habitUnit } from "@/domain/habit";
import { displayWeight } from "@/domain/units";
import { getJson } from "../api-client";
import { fmt, formatDay } from "../forms";
import { AsyncCard, ErrorState, PageHeader } from "../components/states";
import { useRequest } from "../use-request";
import { useProfile } from "../use-profile";
import { CoachBrief } from "./CoachBrief";
import { CoachCard } from "./CoachCard";
import { EnergyHero } from "./EnergyHero";

const loadDay = (date: string) => getJson(`/api/v1/day/${date}`, daySummarySchema);

function Stat({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div>
      <p className="font-numeric text-4xl leading-none">
        {value}
        {unit && <span className="unit ml-1 text-sm">{unit}</span>}
      </p>
      <p className="mt-1.5 text-xs text-muted">{label}</p>
    </div>
  );
}

/** "Done", "Not today", "Not done", or progress such as "5 / 8 glasses". */
function habitStatus(h: DaySummary["habits"][number]): string {
  if (h.complete) return "Done";
  if (!h.due) return "Not today";
  if (h.kind === "check") return "Not done";
  return `${fmt(h.value)}${h.target === undefined ? "" : ` / ${fmt(h.target)}`} ${habitUnit(h)}`.trim();
}

/** Today: one request for the day summary. A failed request shows one alert; each card handles loading and empty. */
export function TodayView() {
  const profile = useProfile();
  const { today: date, units } = profile;
  const { state, reload } = useRequest(date, loadDay);
  const weight = (kg: number | null) => {
    if (kg === null) return { value: "–" };
    const shown = displayWeight(kg, units);
    return { value: fmt(shown.value), unit: shown.unit };
  };

  return (
    <>
      <PageHeader title="Today" subtitle={date ? formatDay(date, date) : undefined} />
      {profile.state.status === "success" && profile.state.data === null && (
        <p className="rise mb-4 flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-accent/30 bg-accent-soft px-5 py-3 text-sm">
          <span>Add your profile to get calorie and macro targets.</span>
          <Link href="/more" className="inline-flex min-h-11 items-center font-semibold text-accent">
            Set up profile
          </Link>
        </p>
      )}
      {state.status === "error" ? (
        <div className="card p-5">
          <ErrorState error={state.error} onRetry={reload} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <EnergyHero n={state.status === "success" ? state.data.nutrition : null} />
          {date && profile.state.status === "success" && <CoachBrief today={date} profile={profile.state.data} />}
          <AsyncCard state={state} title="Training" hue="var(--color-accent)" index={1} href="/training" isEmpty={(d: DaySummary) => d.training.sessions === 0} emptyText="No workouts logged yet today.">
            {({ training: t }) => (
              <div className="grid grid-cols-2 gap-3">
                <Stat value={String(t.completedSets)} label="working sets" />
                <Stat {...weight(t.volumeKg)} label="volume" />
              </div>
            )}
          </AsyncCard>
          <AsyncCard state={state} title="Weight" hue="var(--color-trend)" index={2} href="/progress" isEmpty={(d: DaySummary) => d.weight.kg === null && d.weight.trendKg === null} emptyText="No weigh-ins this week.">
            {({ weight: w }) => (
              <div className="grid grid-cols-2 gap-3">
                <Stat {...weight(w.kg)} label="today" />
                <Stat {...weight(w.trendKg)} label="7-day trend" />
              </div>
            )}
          </AsyncCard>
          <AsyncCard state={state} title="Habits" hue="var(--color-fat)" index={3} className="sm:col-span-2" href="/progress" isEmpty={(d: DaySummary) => d.habits.length === 0} emptyText="No habits set up yet.">
            {({ habits }) => (
              <ul className="divide-y divide-line text-sm">
                {habits.map((h) => (
                  <li key={h.habitId} className="flex min-h-11 items-center justify-between gap-2">
                    <span className={`flex items-center gap-2.5 ${h.due ? "font-medium" : "text-muted"}`}>
                      <span aria-hidden="true" className={`grid size-5 place-items-center rounded-full border ${h.complete ? "border-accent bg-accent text-on-accent" : "border-line"}`}>
                        {h.complete && <Check className="size-3.5" strokeWidth={3} />}
                      </span>
                      {h.name}
                    </span>
                    <span className={`font-mono text-xs ${h.complete ? "font-semibold text-accent" : "text-muted"}`}>{habitStatus(h)}</span>
                  </li>
                ))}
              </ul>
            )}
          </AsyncCard>
          {date && <CoachCard key={date} date={date} />}
        </div>
      )}
    </>
  );
}
