"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import type { Stored } from "@/domain/entities";
import { coachDay, type TrainingPlan } from "@/domain/training/plan";
import { Button, Card, Field, FormActions, FormMessages, inputClass } from "../components/form";
import { newId } from "@/domain/ids";
import { str } from "../forms";
import { useSave } from "../use-save";
import { draftToPlan, planToDraft, type ExerciseRow, type PlanDraft } from "./plan-draft";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const small = `${inputClass} px-2 text-center`;

/**
 * Builds or edits the exercises on each day of a split, and which weekday each day falls on. Used for the
 * manual plan path and for adjusting a coach plan. Suggestions come from the coach's library for the day.
 */
export function PlanEditor({ plan, version, title, onSaved, onCancel }: { plan: TrainingPlan; version?: number; title: string; onSaved: (p: Stored<"plans">) => void; onCancel: () => void }) {
  const [d, setD] = useState<PlanDraft>(() => planToDraft(plan));
  const [active, setActive] = useState(0);
  const { save, saving, error, fieldError } = useSave("plans");
  const day = d.days[active]!;
  const di = active;

  const setDay = (patch: Partial<PlanDraft["days"][number]>) => setD({ ...d, days: d.days.map((x, i) => (i === di ? { ...x, ...patch } : x)) });
  const setRow = (ri: number, patch: Partial<ExerciseRow>) => setDay({ exercises: day.exercises.map((r, i) => (i === ri ? { ...r, ...patch } : r)) });
  const suggestions = coachDay({ key: day.key, name: day.name, focus: day.focus, muscles: day.muscles }, { ...plan.prefs, sessionMinutes: 150 }).exercises.filter(
    (e) => !day.exercises.some((r) => r.name.trim().toLowerCase() === e.name.toLowerCase()),
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await save(draftToPlan(d, plan), version);
    if (r.ok) onSaved(r.value.data);
  }

  const err = (path: string) => fieldError(`days.${di}.${path}`);

  return (
    <Card title={title} className="border-accent">
      <form onSubmit={submit} noValidate className="space-y-5">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Plan days">
          {d.days.map((x, i) => (
            <button
              key={x.key}
              type="button"
              role="tab"
              aria-selected={i === active}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${i === active ? "border-accent bg-accent text-on-accent" : "border-line hover:border-muted/50"}`}
              onClick={() => setActive(i)}
            >
              {x.name || `Day ${i + 1}`}
              <span className="ml-2 font-mono text-2xs opacity-70">{x.exercises.length}</span>
            </button>
          ))}
        </div>

        <div role="tabpanel" className="space-y-3">
          <Field id={`pd-${day.key}-name`} label="Day name" error={err("name")}>
            {(p) => <input {...p} aria-invalid={p.invalid} className={inputClass} value={day.name} maxLength={40} onChange={(e) => setDay({ name: e.target.value })} />}
          </Field>

          {day.exercises.length === 0 && <p className="rounded-2xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted">No exercises yet. Add your own or tap a suggestion.</p>}
          <ol className="space-y-2">
            {day.exercises.map((r, ri) => (
              <li key={r.id} className="grid grid-cols-[1fr_auto] gap-2 rounded-2xl bg-surface-2 p-3 @lg:grid-cols-[1fr_auto_auto]">
                <input aria-label={`Exercise ${ri + 1} name`} className={inputClass} placeholder="e.g. Goblet squat" value={r.name} maxLength={80} onChange={(e) => setRow(ri, { name: e.target.value })} />
                <button type="button" aria-label={`Remove ${r.name || "exercise"}`} className="grid size-12 place-items-center rounded-2xl text-muted hover:bg-surface hover:text-danger @lg:order-last" onClick={() => setDay({ exercises: day.exercises.filter((_, i) => i !== ri) })}>
                  <X className="size-4" aria-hidden="true" />
                </button>
                <div className="col-span-2 grid grid-cols-3 gap-2 @lg:col-span-1 @lg:w-64">
                  {(["sets", "repsMin", "repsMax"] as const).map((k) => (
                    <label key={k} className="flex flex-col gap-1 text-2xs text-muted">
                      {k === "sets" ? "Sets" : k === "repsMin" ? "Reps from" : "Reps to"}
                      <input aria-label={`Exercise ${ri + 1} ${k}`} inputMode="numeric" className={small} value={r[k]} onChange={(e) => setRow(ri, { [k]: e.target.value })} />
                    </label>
                  ))}
                </div>
                {(err(`exercises.${ri}.name`) ?? err(`exercises.${ri}.repsMax`) ?? err(`exercises.${ri}.sets`))?.map((m) => (
                  <p key={m} className="col-span-full text-xs text-danger">
                    {m}
                  </p>
                ))}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setDay({ exercises: [...day.exercises, newRow()] })} disabled={day.exercises.length >= 15}>
              <Plus className="size-4" aria-hidden="true" />
              Add exercise
            </Button>
          </div>
          {suggestions.length > 0 && (
            <div>
              <p className="eyebrow mb-2">Suggested for {day.name || "this day"}</p>
              <ul className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <li key={s.name}>
                    <button
                      type="button"
                      disabled={day.exercises.length >= 15}
                      className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-xs font-semibold hover:border-accent disabled:opacity-50"
                      onClick={() => setDay({ exercises: [...day.exercises, { id: newId(), name: s.name, sets: str(s.sets), repsMin: str(s.repsMin), repsMax: str(s.repsMax) }] })}
                    >
                      <Plus className="size-3" aria-hidden="true" />
                      {s.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Week</legend>
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAYS.map((w, i) => (
              <label key={w} className="flex flex-col gap-1 text-center text-2xs text-muted">
                {w}
                <select
                  aria-label={`${w} session`}
                  className="min-h-11 w-full rounded-xl border border-line bg-surface-2/60 px-0.5 text-center text-xs text-ink"
                  value={d.schedule[i] ?? ""}
                  onChange={(e) => setD({ ...d, schedule: d.schedule.map((k, j) => (j === i ? e.target.value || null : k)) })}
                >
                  <option value="">Rest</option>
                  {d.days.map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.key}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {fieldError("schedule")?.map((m) => (
            <p key={m} className="mt-1 text-xs text-danger">
              {m}
            </p>
          ))}
        </fieldset>

        {!error?.fieldErrors && <FormMessages error={error} />}
        {error?.fieldErrors && <p className="text-sm text-danger">Check the highlighted days: {invalidDays(error.fieldErrors, d)}.</p>}
        <FormActions>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving…" : "Save plan"}
          </Button>
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        </FormActions>
      </form>
    </Card>
  );
}

const newRow = (): ExerciseRow => ({ id: newId(), name: "", sets: "3", repsMin: "8", repsMax: "12" });

function invalidDays(errors: Record<string, string[]>, d: PlanDraft): string {
  const days = new Set<string>();
  for (const path of Object.keys(errors)) {
    const m = /^days\.(\d+)/.exec(path);
    if (m) days.add(d.days[Number(m[1])]?.name || `Day ${Number(m[1]) + 1}`);
    else days.add("week");
  }
  return [...days].join(", ");
}

