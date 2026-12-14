"use client";

import { useState } from "react";
import type { Stored } from "@/domain/entities";
import type { AppError, Warning } from "@/domain/result";
import { addDays } from "@/domain/time";
import { activePlan, weekStart, type PlanDay } from "@/domain/training/plan";
import { rankSplits } from "@/domain/training/rank";
import { displayWeight, mToDistance, unitLabels, type UnitSystem } from "@/domain/units";
import { sessionTotals } from "@/domain/workout";
import { api } from "../api-client";
import { DayNav } from "../components/DayNav";
import { Meter } from "../components/metric";
import { Button, Card, DeleteButton, FormMessages } from "../components/form";
import { EmptyState, ErrorState, PageHeader, PageLoading } from "../components/states";
import { fmt, nowTime, timeOf } from "../forms";
import { useProfile } from "../use-profile";
import { useRequest } from "../use-request";
import { useSave } from "../use-save";
import { newWorkoutDraft, workoutToDraft, type WorkoutDraft } from "./workout-draft";
import { WorkoutForm } from "./WorkoutForm";
import { ActivePlanCard } from "./ActivePlanCard";
import { PlanEditor } from "./PlanEditor";
import { SplitFlow } from "./SplitFlow";
import { defaultPrefs, ensureExercises, progressionFor, sessionDraft } from "./plan-session";

const loadWorkouts = (date: string) => api.workouts.list({ from: date, to: date });
const loadExercises = () => api.exercises.list();
const loadPlans = () => api.plans.list();
/** Four full weeks back from this Monday: enough for this week's strip and 4-week adherence. */
const loadRecent = (today: string) => api.workouts.list({ from: addDays(weekStart(today), -21), to: today });

function SplitTeaser({ goal, onChoose }: { goal: Parameters<typeof rankSplits>[1]; onChoose: () => void }) {
  const top = rankSplits(defaultPrefs(null, goal), goal)[0]!;
  return (
    <section className="card rise relative overflow-hidden p-5" aria-labelledby="teaser-title">
      <div className="pointer-events-none absolute -top-20 -right-10 size-56 rounded-full bg-accent/15 blur-3xl" aria-hidden="true" />
      <p className="eyebrow">Training split</p>
      <h2 id="teaser-title" className="mt-1 font-display text-2xl sm:text-3xl">
        Train on a plan built for you
      </h2>
      <p className="mt-2 max-w-prose text-sm text-muted">
        Seven proven splits, ranked for your days, experience, setup and goal. Likely fit: <span className="font-semibold text-ink">{top.split.name}</span>. Or build your own.
      </p>
      <Button variant="primary" className="mt-4" onClick={onChoose}>
        Find my split
      </Button>
    </section>
  );
}

const STATUS_LABEL = { planned: "Planned", in_progress: "In progress", completed: "Completed" } as const;

function WorkoutCard({ w, units, names, canEdit, onEdit, onDeleted }: { w: Stored<"workouts">; units: UnitSystem; names: Map<string, string>; canEdit: boolean; onEdit: () => void; onDeleted: () => void }) {
  const { remove, saving, error } = useSave("workouts");
  const t = sessionTotals(w);
  const vol = displayWeight(t.volumeKg, units);
  const stats = [
    { value: String(t.workingSets), unit: "", label: "working sets", show: true },
    { value: fmt(vol.value, 0), unit: vol.unit, label: "volume", show: t.volumeKg > 0 },
    { value: fmt(t.cardioSec / 60, 0), unit: "min", label: "cardio", show: t.cardioSec > 0 },
    { value: fmt(mToDistance(t.distanceM, units), 2), unit: unitLabels(units).distance, label: "distance", show: t.distanceM > 0 },
  ].filter((s) => s.show);
  const most = Math.max(1, ...w.exercises.map((e) => e.sets.length));
  return (
    <li className="card lift scroll-in p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-xl">{w.title ?? "Workout"}</h3>
          <p className="eyebrow mt-1">{timeOf(w.occurredAt)}</p>
        </div>
        <span className={`eyebrow rounded-full px-3 py-1 font-semibold ${w.status === "completed" ? "bg-accent-soft text-accent" : "border border-line"}`}>
          {STATUS_LABEL[w.status]}
        </span>
      </div>
      <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
        {stats.map(({ value, unit, label }) => (
          <div key={label} className="flex flex-col-reverse gap-1.5">
            <dt className="eyebrow">{label}</dt>
            <dd className="font-numeric text-3xl leading-none">
              {value}
              {unit && <span className="unit ml-1 text-xs">{unit}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <ul className="mt-4 space-y-2 text-sm">
        {w.exercises.map((e, i) => (
          <li key={i} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
            <span className="font-medium">{names.get(e.exerciseId) ?? "Deleted exercise"}</span>
            <span className="font-mono text-xs text-muted">
              {e.sets.length} set{e.sets.length === 1 ? "" : "s"}
            </span>
            <Meter className="col-span-2 h-1" share={e.sets.length / most} color="var(--color-accent)" index={i} />
          </li>
        ))}
      </ul>
      {w.notes && <p className="mt-2 text-sm text-muted">{w.notes}</p>}
      <FormMessages error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={onEdit} disabled={!canEdit}>
          Edit
        </Button>
        <DeleteButton disabled={saving} onConfirm={async () => (await remove(w)) && onDeleted()} />
      </div>
    </li>
  );
}

/** Workouts for one day: strength sets with reps and load, cardio with time and distance. */
export function TrainingView() {
  const profile = useProfile();
  const { today, units } = profile;
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;
  const workouts = useRequest(date, loadWorkouts);
  const exercises = useRequest("exercises", loadExercises);
  const [editing, setEditing] = useState<{ draft: WorkoutDraft; version?: number } | null>(null);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const plans = useRequest("plans", loadPlans);
  const recent = useRequest(today, loadRecent);
  const [mode, setMode] = useState<"view" | "choose" | "edit">("view");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<AppError | null>(null);
  // Exercises created when starting a plan session, shown until the catalogue reload brings them in.
  const [added, setAdded] = useState<Stored<"exercises">[]>([]);

  if (!today || !date) return <PageLoading title="Training" />;
  const loaded = exercises.state.status === "success" ? exercises.state.data : [];
  const catalog = [...loaded, ...added.filter((a) => !loaded.some((e) => e.id === a.id))];
  const plan = plans.state.status === "success" ? activePlan(plans.state.data) : null;
  const goal = profile.state.status === "success" ? profile.state.data?.goal : undefined;
  const recentWorkouts = recent.state.status === "success" ? recent.state.data : [];
  const progression = plan ? progressionFor(plan, catalog, recentWorkouts) : new Map();
  const onPlanSaved = () => {
    setMode("view");
    plans.reload();
  };

  async function start(day: PlanDay) {
    setStarting(true);
    setStartError(null);
    const r = await ensureExercises(day.exercises.map((e) => e.name), catalog, api.exercises.create);
    setStarting(false);
    if (!r.ok) return setStartError(r.error);
    setAdded((prev) => [...prev, ...r.value.created]);
    if (r.value.created.length) exercises.reload();
    setWarnings([]);
    setEditing({ draft: sessionDraft(day, r.value.ids, date!, nowTime(), progression, units) });
  }

  if (mode === "choose") {
    return (
      <SplitFlow goal={goal} current={plan} initialPrefs={defaultPrefs(plan, goal)} today={today} onSaved={onPlanSaved} onCancel={() => setMode("view")} />
    );
  }
  if (mode === "edit" && plan) {
    return (
      <>
        <PageHeader title="Training" />
        <PlanEditor title={`Edit ${plan.splitName}`} plan={plan} version={plan.version} onSaved={onPlanSaved} onCancel={() => setMode("view")} />
      </>
    );
  }
  const names = new Map(catalog.map((e) => [e.id, e.name]));
  const failed = [workouts, exercises, profile].find((r) => r.state.status === "error");
  // Units come from the profile: never open a form while they are unknown, or lb could be saved as kg.
  const ready = exercises.state.status === "success" && profile.state.status === "success";

  return (
    <>
      <PageHeader title="Training" />
      <div className="mb-6">
        {plans.state.status === "error" ? (
          <Card>
            <ErrorState error={plans.state.error} onRetry={plans.reload} />
          </Card>
        ) : plans.state.status !== "success" ? (
          <div className="h-48 skeleton rounded-3xl" aria-busy="true" aria-label="Loading your plan" />
        ) : plan ? (
          <ActivePlanCard plan={plan} date={date} today={today} workouts={recentWorkouts} progression={progression} units={units} starting={starting || !ready} onStart={start} onEdit={() => setMode("edit")} onChange={() => setMode("choose")} />
        ) : (
          <SplitTeaser goal={goal} onChoose={() => setMode("choose")} />
        )}
        <FormMessages error={startError} />
      </div>
      <DayNav date={date} today={today} onChange={(d) => { setPicked(d); setEditing(null); setWarnings([]); }} />
      <div className="space-y-4">
        {editing ? (
          <WorkoutForm
            key={editing.draft.id}
            {...editing}
            today={today}
            units={units}
            exercises={catalog}
            onExerciseAdded={exercises.reload}
            onCancel={() => setEditing(null)}
            onSaved={(w, warn) => {
              setEditing(null);
              setWarnings(warn);
              if (w.localDate !== date) setPicked(w.localDate);
              else workouts.reload();
              recent.reload();
            }}
          />
        ) : (
          <Button variant="primary" className="w-full sm:w-auto" disabled={!ready} onClick={() => setEditing({ draft: newWorkoutDraft(date, nowTime()) })}>
            Log workout
          </Button>
        )}
        <FormMessages warnings={warnings} />
        {failed?.state.status === "error" ? (
          <Card>
            <ErrorState error={failed.state.error} onRetry={failed.reload} />
          </Card>
        ) : workouts.state.status !== "success" ? (
          <div className="h-28 skeleton rounded-3xl" aria-busy="true" aria-label="Loading workouts" />
        ) : workouts.state.data.length === 0 ? (
          <EmptyState>No workouts logged for this day.</EmptyState>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {workouts.state.data.map((w) => (
              <WorkoutCard key={w.id} w={w} units={units} names={names} canEdit={ready} onDeleted={() => { workouts.reload(); recent.reload(); }} onEdit={() => { setWarnings([]); setEditing({ draft: workoutToDraft(w, units), version: w.version }); }} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
