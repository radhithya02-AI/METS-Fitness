"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import type { Stored } from "@/domain/entities";
import { habitDays, habitUnit, isDueOn } from "@/domain/habit";
import { newId } from "@/domain/ids";
import { addDays } from "@/domain/time";
import { api } from "../api-client";
import { DayNav } from "../components/DayNav";
import { Button, Card, DeleteButton, Field, FormMessages, inputClass } from "../components/form";
import { EmptyState, ErrorState } from "../components/states";
import { fmt, formatDay, num } from "../forms";
import { useRequest } from "../use-request";
import { useSave } from "../use-save";
import { draftToHabit, newHabitDraft, type HabitDraft } from "./progress-draft";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const loadHabits = () => api.habits.list();
/** Logs for the week ending on the chosen day, for the strip and today's value. */
const loadLogs = (date: string) => api.habitLogs.list({ from: addDays(date, -6), to: date });

function HabitForm({ onSaved, onCancel }: { onSaved: () => void; onCancel: () => void }) {
  const [d, setD] = useState<HabitDraft>(newHabitDraft);
  const { save, saving, error, fieldError } = useSave("habits");
  return (
    <form
      noValidate
      className="space-y-3 rounded-2xl bg-surface-2 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if ((await save(draftToHabit(d))).ok) onSaved();
      }}
    >
      <div className="grid grid-cols-2 gap-3 @xl:grid-cols-4">
        <Field id="h-name" label="Habit" error={fieldError("name")} className="col-span-2">
          {(p) => <input {...p} aria-invalid={p.invalid} className={inputClass} placeholder="e.g. Drink water" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />}
        </Field>
        <Field id="h-kind" label="Track as">
          {(p) => (
            <select {...p} className={inputClass} value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as HabitDraft["kind"] })}>
              <option value="check">Done / not done</option>
              <option value="count">A count</option>
              <option value="duration">Minutes</option>
            </select>
          )}
        </Field>
        <Field id="h-schedule" label="Schedule">
          {(p) => (
            <select {...p} className={inputClass} value={d.scheduleType} onChange={(e) => setD({ ...d, scheduleType: e.target.value as HabitDraft["scheduleType"] })}>
              <option value="daily">Every day</option>
              <option value="weekdays">Set days</option>
              <option value="times_per_week">Times per week</option>
            </select>
          )}
        </Field>
        {d.kind !== "check" && (
          <>
            <Field id="h-target" label="Daily target" error={fieldError("target")}>
              {(p) => <input {...p} aria-invalid={p.invalid} inputMode="decimal" className={inputClass} value={d.target} onChange={(e) => setD({ ...d, target: e.target.value })} />}
            </Field>
            <Field id="h-unit" label="Unit (optional)" error={fieldError("unit")}>
              {(p) => <input {...p} className={inputClass} placeholder={d.kind === "duration" ? "min" : "glasses"} value={d.unit} onChange={(e) => setD({ ...d, unit: e.target.value })} />}
            </Field>
          </>
        )}
        {d.scheduleType === "times_per_week" && (
          <Field id="h-times" label="Times a week" error={fieldError("schedule.times")}>
            {(p) => <input {...p} aria-invalid={p.invalid} inputMode="numeric" className={inputClass} value={d.times} onChange={(e) => setD({ ...d, times: e.target.value })} />}
          </Field>
        )}
      </div>
      {d.scheduleType === "weekdays" && (
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Days</legend>
          <div className="flex flex-wrap gap-1">
            {DAY_NAMES.map((name, i) => {
              const on = d.days.includes(i);
              return (
                <Button key={name} variant={on ? "primary" : "secondary"} aria-pressed={on} className="min-w-11 px-2" onClick={() => setD({ ...d, days: on ? d.days.filter((x) => x !== i) : [...d.days, i] })}>
                  {name}
                </Button>
              );
            })}
          </div>
          {fieldError("schedule.days")?.map((m) => <p key={m} className="text-xs text-danger">{m}</p>)}
        </fieldset>
      )}
      <FormMessages error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={saving}>
          Save habit
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function HabitRow({ habit, logs, date, onLogged, onArchived }: { habit: Stored<"habits">; logs: Stored<"habitLogs">[]; date: string; onLogged: () => void; onArchived: () => void }) {
  const log = logs.find((l) => l.habitId === habit.id && l.localDate === date);
  const logSave = useSave("habitLogs");
  const habitSave = useSave("habits");
  const [value, setValue] = useState(log ? String(log.value) : "");
  const days = habitDays(habit, logs, date);

  const record = async (v: number) => {
    const r = await logSave.save({ id: log?.id ?? newId(), habitId: habit.id, localDate: date, value: v }, log?.version);
    if (r.ok) onLogged();
  };
  const archive = async () => (await habitSave.save({ ...habit, archivedAt: new Date().toISOString() }, habit.version)).ok && onArchived();

  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">{habit.name}</p>
          <p className="text-xs text-muted">
            {habit.kind === "check" ? "Done / not done" : `Target ${fmt(habit.target ?? 0)} ${habitUnit(habit)}`}
            {!isDueOn(habit, date) && " · not scheduled this day"}
          </p>
        </div>
        {habit.kind === "check" ? (
          <Button variant={log?.value === 1 ? "primary" : "secondary"} aria-pressed={log?.value === 1} disabled={logSave.saving} onClick={() => record(log?.value === 1 ? 0 : 1)}>
            {log?.value === 1 ? <><Check aria-hidden="true" className="size-4" strokeWidth={3} /> Done</> : "Mark done"}
          </Button>
        ) : (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = num(value); if (v !== undefined) void record(v); }}>
            <input aria-label={`${habit.name} amount`} inputMode="decimal" className={`${inputClass} w-24!`} value={value} onChange={(e) => setValue(e.target.value)} />
            <Button type="submit" disabled={logSave.saving}>
              Save
            </Button>
          </form>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3">
        <ol className="flex min-w-40 flex-1 gap-1" aria-label={`${habit.name}, last 7 days`}>
          {days.map((d) => (
            <li
              key={d.localDate}
              title={`${formatDay(d.localDate, date)}: ${d.complete ? "done" : d.due ? "not done" : "not scheduled"}`}
              className={`h-2.5 flex-1 rounded-full ${d.complete ? "bg-accent shadow-[0_0_10px_-2px_var(--color-accent)]" : d.due ? "bg-muted/40" : "bg-surface-2"}`}
            />
          ))}
        </ol>
        <DeleteButton label="Archive" disabled={habitSave.saving} onConfirm={archive} />
      </div>
      <FormMessages error={logSave.error ?? habitSave.error} />
    </li>
  );
}

/** Habit check-ins for a chosen day, with a 7-day strip. Archiving keeps past logs. */
export function HabitsSection({ today }: { today: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;
  const habits = useRequest("habits", loadHabits);
  const logs = useRequest(date, loadLogs);
  const [adding, setAdding] = useState(false);
  const failed = [habits, logs].find((r) => r.state.status === "error");
  const active = habits.state.status === "success" ? habits.state.data.filter((h) => !h.archivedAt) : [];
  const logList = logs.state.status === "success" ? logs.state.data : [];

  return (
    <Card title="Habits" actions={!adding && <Button onClick={() => setAdding(true)}>New habit</Button>}>
      {adding && (
        <div className="mb-4">
          <HabitForm onCancel={() => setAdding(false)} onSaved={() => { setAdding(false); habits.reload(); }} />
        </div>
      )}
      <DayNav date={date} today={today} onChange={setPicked} />
      {failed?.state.status === "error" ? (
        <ErrorState error={failed.state.error} onRetry={failed.reload} />
      ) : habits.state.status !== "success" || logs.state.status !== "success" ? (
        <div className="h-24 skeleton" aria-busy="true" aria-label="Loading habits" />
      ) : active.length === 0 ? (
        <EmptyState>No habits yet. Add one to track it daily.</EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {active.map((h) => (
            <HabitRow key={`${h.id}-${date}`} habit={h} logs={logList} date={date} onLogged={logs.reload} onArchived={habits.reload} />
          ))}
        </ul>
      )}
    </Card>
  );
}
