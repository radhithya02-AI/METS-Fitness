"use client";

import { useState } from "react";
import type { Stored } from "@/domain/entities";
import type { Warning } from "@/domain/result";
import { addDays, earliestLogDate } from "@/domain/time";
import { displayWeight } from "@/domain/units";
import { trendChangeKg, weightSeries } from "@/domain/weight";
import { api } from "../api-client";
import { Button, Card, DeleteButton, Field, FormMessages, inputClass } from "../components/form";
import { EmptyState, ErrorState } from "../components/states";
import { fmt, nowTime } from "../forms";
import { useRequest } from "../use-request";
import { useSave } from "../use-save";
import { draftToWeight, newWeightDraft, weightToDraft, type WeightDraft } from "./progress-draft";
import { WeightChart } from "./WeightChart";

type Units = "metric" | "imperial";
const RANGES = [30, 90, 365] as const;

/** Key encodes the range so changing it refetches; trend needs 6 extra days before the range starts. */
const loadWeights = (key: string) => {
  const [from, to] = key.split("_") as [string, string];
  return api.weights.list({ from: addDays(from, -6), to });
};

function WeightForm({ draft: initial, version, today, units, onSaved, onCancel }: { draft: WeightDraft; version?: number; today: string; units: Units; onSaved: (w: Warning[]) => void; onCancel: () => void }) {
  const [d, setD] = useState(initial);
  const { save, saving, error, fieldError } = useSave("weights");
  const u = units === "imperial" ? { w: "lb", l: "in" } : { w: "kg", l: "cm" };
  const set = (k: keyof WeightDraft) => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value });
  return (
    <form
      noValidate
      className="space-y-3 rounded-xl bg-surface-2 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await save(draftToWeight(d, units), version);
        if (r.ok) onSaved(r.value.warnings);
      }}
    >
      <div className="grid grid-cols-2 gap-3 @xl:grid-cols-4">
        <Field id="wt-weight" label={`Weight (${u.w})`} error={fieldError("weightKg")}>
          {(p) => <input {...p} aria-invalid={p.invalid} inputMode="decimal" className={inputClass} value={d.weight} onChange={set("weight")} autoFocus />}
        </Field>
        <Field id="wt-date" label="Date" error={fieldError("localDate")}>
          {(p) => <input {...p} aria-invalid={p.invalid} type="date" className={inputClass} min={earliestLogDate(today)} max={today} value={d.localDate} onChange={set("localDate")} />}
        </Field>
        <Field id="wt-time" label="Time">
          {(p) => <input {...p} type="time" className={inputClass} value={d.time} onChange={set("time")} />}
        </Field>
        <Field id="wt-fat" label="Body fat % (optional)" error={fieldError("bodyFatPct")}>
          {(p) => <input {...p} aria-invalid={p.invalid} inputMode="decimal" className={inputClass} value={d.bodyFatPct} onChange={set("bodyFatPct")} />}
        </Field>
        <Field id="wt-waist" label={`Waist ${u.l} (optional)`} error={fieldError("waistCm")}>
          {(p) => <input {...p} aria-invalid={p.invalid} inputMode="decimal" className={inputClass} value={d.waist} onChange={set("waist")} />}
        </Field>
        <Field id="wt-note" label="Note (optional)" className="col-span-2 @xl:col-span-3">
          {(p) => <input {...p} className={inputClass} maxLength={200} value={d.note} onChange={set("note")} />}
        </Field>
      </div>
      <FormMessages error={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving…" : "Save weigh-in"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function WeightRow({ w, units, onEdit, onDeleted }: { w: Stored<"weights">; units: Units; onEdit: () => void; onDeleted: () => void }) {
  const { remove, saving, error } = useSave("weights");
  const shown = displayWeight(w.weightKg, units);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <div>
        <p className="tabular-nums">
          <span className="font-medium">{fmt(shown.value)} {shown.unit}</span>
          {w.bodyFatPct !== undefined && <span className="text-muted"> · {fmt(w.bodyFatPct)}% fat</span>}
        </p>
        <p className="text-xs text-muted">{w.localDate}{w.note ? ` · ${w.note}` : ""}</p>
        <FormMessages error={error} />
      </div>
      <div className="flex gap-1">
        <Button variant="ghost" onClick={onEdit}>
          Edit
        </Button>
        <DeleteButton disabled={saving} onConfirm={async () => (await remove(w)) && onDeleted()} />
      </div>
    </li>
  );
}

export function WeightSection({ today, units }: { today: string; units: Units }) {
  const [range, setRange] = useState<(typeof RANGES)[number]>(90);
  const from = addDays(today, -(range - 1));
  const weights = useRequest(`${from}_${today}`, loadWeights);
  const [editing, setEditing] = useState<{ draft: WeightDraft; version?: number } | null>(null);
  const [warnings, setWarnings] = useState<Warning[]>([]);

  const saved = (w: Warning[]) => {
    setEditing(null);
    setWarnings(w);
    weights.reload();
  };

  const series = weights.state.status === "success" ? weightSeries(weights.state.data).filter((p) => p.localDate >= from) : [];
  const change = trendChangeKg(series);
  const inRange = weights.state.status === "success" ? weights.state.data.filter((w) => w.localDate >= from).reverse() : [];

  return (
    <Card
      title="Weight"
      actions={
        <div className="flex gap-1" role="group" aria-label="Range">
          {RANGES.map((r) => (
            <Button key={r} variant={r === range ? "secondary" : "ghost"} aria-pressed={r === range} onClick={() => setRange(r)}>
              {r === 365 ? "1y" : `${r}d`}
            </Button>
          ))}
        </div>
      }
    >
      <div className="space-y-4">
        {editing ? (
          <WeightForm key={editing.draft.id} {...editing} today={today} units={units} onSaved={saved} onCancel={() => setEditing(null)} />
        ) : (
          <Button variant="primary" onClick={() => { setWarnings([]); setEditing({ draft: newWeightDraft(today, nowTime()) }); }}>
            Log weigh-in
          </Button>
        )}
        <FormMessages warnings={warnings} />
        {weights.state.status === "error" ? (
          <ErrorState error={weights.state.error} onRetry={weights.reload} />
        ) : weights.state.status === "loading" ? (
          <div className="h-44 animate-pulse rounded-xl bg-surface-2" aria-busy="true" aria-label="Loading weights" />
        ) : series.length === 0 ? (
          <EmptyState>No weigh-ins in this range yet.</EmptyState>
        ) : (
          <>
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <p>
                <span className="text-muted">Trend </span>
                <span className="font-semibold tabular-nums">
                  {fmt(displayWeight(series.at(-1)!.trendKg, units).value)} {displayWeight(0, units).unit}
                </span>
              </p>
              {change !== null && (
                <p>
                  <span className="text-muted">Change </span>
                  <span className="font-semibold tabular-nums">
                    {change > 0 ? "+" : ""}
                    {fmt(displayWeight(change, units).value)} {displayWeight(0, units).unit}
                  </span>
                </p>
              )}
            </div>
            <WeightChart series={series} to={today} units={units} />
            <ul className="divide-y divide-line">
              {inRange.map((w) => (
                <WeightRow key={w.id} w={w} units={units} onDeleted={weights.reload} onEdit={() => { setWarnings([]); setEditing({ draft: weightToDraft(w, units), version: w.version }); }} />
              ))}
            </ul>
          </>
        )}
      </div>
    </Card>
  );
}
