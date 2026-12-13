"use client";

import { useState } from "react";
import type { Stored } from "@/domain/entities";
import type { Warning } from "@/domain/result";
import { displayWeight, mToDistance, unitLabels, type UnitSystem } from "@/domain/units";
import { sessionTotals } from "@/domain/workout";
import { api } from "../api-client";
import { DayNav } from "../components/DayNav";
import { Button, Card, DeleteButton, FormMessages } from "../components/form";
import { EmptyState, ErrorState, PageHeader, PageLoading } from "../components/states";
import { fmt, nowTime, timeOf } from "../forms";
import { useProfile } from "../use-profile";
import { useRequest } from "../use-request";
import { useSave } from "../use-save";
import { newWorkoutDraft, workoutToDraft, type WorkoutDraft } from "./workout-draft";
import { WorkoutForm } from "./WorkoutForm";

const loadWorkouts = (date: string) => api.workouts.list({ from: date, to: date });
const loadExercises = () => api.exercises.list();

const STATUS_LABEL = { planned: "Planned", in_progress: "In progress", completed: "Completed" } as const;

function WorkoutCard({ w, units, names, canEdit, onEdit, onDeleted }: { w: Stored<"workouts">; units: UnitSystem; names: Map<string, string>; canEdit: boolean; onEdit: () => void; onDeleted: () => void }) {
  const { remove, saving, error } = useSave("workouts");
  const t = sessionTotals(w);
  const vol = displayWeight(t.volumeKg, units);
  const stats = [
    `${t.workingSets} working sets`,
    t.volumeKg > 0 && `${fmt(vol.value, 0)} ${vol.unit} volume`,
    t.cardioSec > 0 && `${fmt(t.cardioSec / 60, 0)} min cardio`,
    t.distanceM > 0 && `${fmt(mToDistance(t.distanceM, units), 2)} ${unitLabels(units).distance}`,
  ].filter(Boolean);
  return (
    <li className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">{w.title ?? "Workout"}</h3>
        <p className="text-sm text-muted">
          {timeOf(w.occurredAt)} · {STATUS_LABEL[w.status]}
        </p>
      </div>
      <p className="mt-1 text-sm tabular-nums text-muted">{stats.join(" · ")}</p>
      <ul className="mt-2 space-y-1 text-sm">
        {w.exercises.map((e, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span>{names.get(e.exerciseId) ?? "Deleted exercise"}</span>
            <span className="text-muted">
              {e.sets.length} set{e.sets.length === 1 ? "" : "s"}
            </span>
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

  if (!today || !date) return <PageLoading title="Training" />;
  const catalog = exercises.state.status === "success" ? exercises.state.data : [];
  const names = new Map(catalog.map((e) => [e.id, e.name]));
  const failed = [workouts, exercises, profile].find((r) => r.state.status === "error");
  // Units come from the profile: never open a form while they are unknown, or lb could be saved as kg.
  const ready = exercises.state.status === "success" && profile.state.status === "success";

  return (
    <>
      <PageHeader title="Training" />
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
          <div className="h-28 animate-pulse rounded-2xl bg-surface-2" aria-busy="true" aria-label="Loading workouts" />
        ) : workouts.state.data.length === 0 ? (
          <EmptyState>No workouts logged for this day.</EmptyState>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {workouts.state.data.map((w) => (
              <WorkoutCard key={w.id} w={w} units={units} names={names} canEdit={ready} onDeleted={workouts.reload} onEdit={() => { setWarnings([]); setEditing({ draft: workoutToDraft(w, units), version: w.version }); }} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
