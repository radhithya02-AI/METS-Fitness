"use client";

import { useState } from "react";
import type { Stored } from "@/domain/entities";
import { newId } from "@/domain/ids";
import type { Warning } from "@/domain/result";
import { earliestLogDate } from "@/domain/time";
import { unitLabels, type UnitSystem } from "@/domain/units";
import { Button, Card, Field, FormMessages, inputClass, FormActions } from "../components/form";
import { useSave } from "../use-save";
import { assist } from "../api-client";
import { AssistBox } from "../components/AssistBox";
import { isOn, useAssistStatus } from "../use-assist-status";
import { draftToWorkout, emptySet, nextSet, withAssistExercises, type ExerciseDraft, type SetDraft, type WorkoutDraft } from "./workout-draft";

type Props = {
  draft: WorkoutDraft;
  version?: number;
  today: string;
  units: UnitSystem;
  exercises: Stored<"exercises">[];
  onExerciseAdded: () => void;
  onSaved: (w: Stored<"workouts">, warnings: Warning[]) => void;
  onCancel: () => void;
};

const small = `${inputClass} px-1 text-center`;

function NewExercise({ onCreated }: { onCreated: (e: Stored<"exercises">) => void }) {
  const [name, setName] = useState("");
  // Made once per new exercise, so a retried create can't add a duplicate.
  const [id, setId] = useState(newId);
  const [kind, setKind] = useState<Stored<"exercises">["kind"]>("strength");
  const { save, saving, fieldError, error } = useSave("exercises");
  async function create() {
    const r = await save({ id, name, kind });
    if (r.ok) {
      setName("");
      setId(newId());
      onCreated(r.value.data);
    }
  }
  return (
    <div className="rounded-2xl border border-dashed border-line p-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
        <Field id="ex-new-name" label="New exercise" error={fieldError("name")}>
          {(p) => <input {...p} aria-invalid={p.invalid} className={inputClass} placeholder="e.g. Back squat" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => {
            // This sits inside the workout form: Enter creates the exercise instead of saving the workout.
            if (e.key === "Enter") {
              e.preventDefault();
              void create();
            }
          }} />}
        </Field>
        <Field id="ex-new-kind" label="Type">
          {(p) => (
            <select {...p} className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="strength">Strength</option>
              <option value="cardio">Cardio</option>
              <option value="mobility">Mobility</option>
            </select>
          )}
        </Field>
        <Button onClick={create} disabled={saving}>
          Create and add
        </Button>
      </div>
      {!error?.fieldErrors && <FormMessages error={error} />}
    </div>
  );
}

function SetRow({ set, kind, units, n, onChange, onRemove, errors }: { set: SetDraft; kind: ExerciseDraft["exerciseKind"]; units: UnitSystem; n: number; onChange: (s: Partial<SetDraft>) => void; onRemove?: () => void; errors: string[] }) {
  const labels = unitLabels(units);
  const input = (key: Exclude<keyof SetDraft, "isWarmup" | "completed">, label: string, mode: "numeric" | "decimal" = "decimal") => (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}
      <input aria-label={`Set ${n} ${label}`} inputMode={mode} className={small} value={set[key]} onChange={(e) => onChange({ [key]: e.target.value })} />
    </label>
  );
  return (
    <li className="space-y-1">
      <div className="grid grid-cols-[1rem_repeat(3,minmax(0,1fr))_auto] items-end gap-1.5 sm:gap-2">
        <span className="pb-3 text-sm tabular-nums text-muted">{n}</span>
        {kind === "strength" ? (
          <>
            {input("reps", "Reps", "numeric")}
            {input("weight", labels.weight)}
            {input("rpe", "RPE")}
          </>
        ) : (
          <>
            {input("minutes", "Minutes")}
            {kind === "cardio" ? input("distance", labels.distance) : <span />}
            <span />
          </>
        )}
        <div className="flex items-end gap-1">
          <label className="flex flex-col items-center gap-1 text-xs text-muted">
            Warm-up
            <span className="flex min-h-11 items-center">
              <input type="checkbox" aria-label={`Set ${n} warm-up`} className="size-5 accent-[var(--color-accent)]" checked={set.isWarmup} onChange={(e) => onChange({ isWarmup: e.target.checked })} />
            </span>
          </label>
          {onRemove ? (
            <button type="button" aria-label={`Remove set ${n}`} className="min-h-11 min-w-9 rounded-lg text-muted hover:bg-surface-2" onClick={onRemove}>
              ×
            </button>
          ) : (
            <span className="min-w-9" />
          )}
        </div>
      </div>
      {errors.map((e) => (
        <p key={e} className="pl-8 text-xs text-danger">
          {e}
        </p>
      ))}
    </li>
  );
}

export function WorkoutForm({ draft: initial, version, today, units, exercises, onExerciseAdded, onSaved, onCancel }: Props) {
  const [d, setD] = useState(initial);
  const [pick, setPick] = useState("");
  const { save, saving, error, fieldError } = useSave("workouts");
  const ai = useAssistStatus();
  const byId = new Map(exercises.map((e) => [e.id, e]));

  const setExercise = (i: number, ex: ExerciseDraft) => setD({ ...d, exercises: d.exercises.map((e, j) => (j === i ? ex : e)) });
  const addExercise = (e: Stored<"exercises">) => setD({ ...d, exercises: [...d.exercises, { exerciseId: e.id, exerciseKind: e.kind, sets: [emptySet()] }] });
  const errorsAt = (prefix: string) =>
    Object.entries(error?.fieldErrors ?? {}).filter(([k]) => k === prefix || k.startsWith(`${prefix}.`)).flatMap(([, v]) => v);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await save(draftToWorkout(d, units), version);
    if (r.ok) onSaved(r.value.data, r.value.warnings);
  }

  return (
    <Card title={version === undefined ? "Log workout" : "Edit workout"} className="border-accent">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="w-title" label="Title (optional)" error={fieldError("title")} className="sm:col-span-2 lg:col-span-1">
            {(p) => <input {...p} className={inputClass} placeholder="e.g. Upper body" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />}
          </Field>
          <Field id="w-date" label="Date" error={fieldError("localDate")} hint="Up to 365 days back">
            {(p) => <input {...p} aria-invalid={p.invalid} type="date" className={inputClass} min={earliestLogDate(today)} max={today} value={d.localDate} onChange={(e) => setD({ ...d, localDate: e.target.value })} />}
          </Field>
          <Field id="w-time" label="Start time">
            {(p) => <input {...p} type="time" className={inputClass} value={d.time} onChange={(e) => setD({ ...d, time: e.target.value })} />}
          </Field>
          <Field id="w-dur" label="Duration (min)" error={fieldError("endedAt")}>
            {(p) => <input {...p} aria-invalid={p.invalid} inputMode="numeric" className={inputClass} value={d.durationMin} onChange={(e) => setD({ ...d, durationMin: e.target.value })} />}
          </Field>
        </div>

        {isOn(ai, "workout") && (
          <AssistBox
            id="w-assist"
            label="Describe your workout"
            placeholder="e.g. bench 3x8 at 60 kg, then a 20 minute run, 3.5 km"
            run={assist.workout}
            onResult={(r) => setD((prev) => withAssistExercises(prev, r.exercises, units))}
            note={(r) => {
              if (r.unmatched.length) return `Not in your exercises yet: ${r.unmatched.join(", ")}. Create ${r.unmatched.length > 1 ? "them" : "it"} below, then add the sets.`;
              return r.needsConfirmation ? "Some sets may be misread. Check them before saving." : "Check the sets before saving.";
            }}
          />
        )}

        <ol className="space-y-3">
          {d.exercises.map((ex, i) => (
            <li key={i} className="@container rounded-2xl bg-surface-2 p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-medium">
                  {byId.get(ex.exerciseId)?.name ?? "Deleted exercise"} <span className="text-xs font-normal capitalize text-muted">{ex.exerciseKind}</span>
                </h3>
                <Button variant="ghost" onClick={() => setD({ ...d, exercises: d.exercises.filter((_, j) => j !== i) })}>
                  Remove
                </Button>
              </div>
              <ul className="space-y-2">
                {ex.sets.map((s, k) => (
                  <SetRow
                    key={k}
                    n={k + 1}
                    set={s}
                    kind={ex.exerciseKind}
                    units={units}
                    errors={errorsAt(`exercises.${i}.sets.${k}`)}
                    onChange={(patch) => setExercise(i, { ...ex, sets: ex.sets.map((x, m) => (m === k ? { ...x, ...patch } : x)) })}
                    onRemove={ex.sets.length > 1 ? () => setExercise(i, { ...ex, sets: ex.sets.filter((_, m) => m !== k) }) : undefined}
                  />
                ))}
              </ul>
              <Button className="mt-2" onClick={() => setExercise(i, { ...ex, sets: [...ex.sets, nextSet(ex.sets)] })} disabled={ex.sets.length >= 50}>
                Add set
              </Button>
            </li>
          ))}
        </ol>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field id="w-pick" label="Add exercise">
            {(p) => (
              <select {...p} className={inputClass} value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">{exercises.length ? "Choose from your exercises…" : "No exercises yet. Create one below."}</option>
                {[...exercises].sort((a, b) => a.name.localeCompare(b.name)).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.kind})
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Button
            disabled={!pick}
            onClick={() => {
              const e = byId.get(pick);
              if (e) addExercise(e);
              setPick("");
            }}
          >
            Add
          </Button>
        </div>
        <NewExercise onCreated={(e) => { addExercise(e); onExerciseAdded(); }} />

        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="w-status" label="Status">
            {(p) => (
              <select {...p} className={inputClass} value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as WorkoutDraft["status"] })}>
                <option value="completed">Completed</option>
                <option value="in_progress">In progress</option>
                <option value="planned">Planned</option>
              </select>
            )}
          </Field>
          <Field id="w-notes" label="Notes (optional)" error={fieldError("notes")}>
            {(p) => <input {...p} className={inputClass} value={d.notes} maxLength={2000} onChange={(e) => setD({ ...d, notes: e.target.value })} />}
          </Field>
        </div>

        <FormMessages error={error} />
        <FormActions>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving…" : "Save workout"}
          </Button>
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        </FormActions>
      </form>
    </Card>
  );
}
