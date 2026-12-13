"use client";

import { useState } from "react";
import type { Stored } from "@/domain/entities";
import { sumMacros, type MacroTotals } from "@/domain/meal";
import { targetFor } from "@/domain/profile";
import type { Warning } from "@/domain/result";
import { api } from "../api-client";
import { DayNav } from "../components/DayNav";
import { Button, Card, DeleteButton, FormMessages } from "../components/form";
import { EmptyState, ErrorState, PageHeader, PageLoading } from "../components/states";
import { fmt, nowTime } from "../forms";
import { useRequest } from "../use-request";
import { useSave } from "../use-save";
import { useProfile } from "../use-profile";
import { MealForm } from "./MealForm";
import { MEAL_TYPES, mealToDraft, newMealDraft, type MealDraft } from "./meal-draft";

const loadMeals = (date: string) => api.meals.list({ from: date, to: date });
const loadTargets = () => api.targets.list();

type Editing = { draft: MealDraft; version?: number } | null;

function MacroBar({ label, value, target, unit }: { label: string; value: number; target?: number; unit: string }) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0;
  const over = target !== undefined && value > target;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-muted">
          <span className="text-ink">{fmt(value, 0)}</span>
          {target !== undefined && ` / ${fmt(target, 0)}`} {unit}
        </span>
      </div>
      {target !== undefined && (
        <div className="mt-1 h-2 rounded-full bg-surface-2" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={target}>
          <div className={`h-2 rounded-full ${over ? "bg-danger" : "bg-accent"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

function Totals({ totals, target }: { totals: MacroTotals; target: MacroTotals | null }) {
  return (
    <div className="grid gap-4 @md:grid-cols-2">
      <MacroBar label="Calories" value={totals.kcal} target={target?.kcal} unit="kcal" />
      <MacroBar label="Protein" value={totals.proteinG} target={target?.proteinG} unit="g" />
      <MacroBar label="Carbs" value={totals.carbsG} target={target?.carbsG} unit="g" />
      <MacroBar label="Fat" value={totals.fatG} target={target?.fatG} unit="g" />
    </div>
  );
}

function MealCard({ meal, onEdit, onDeleted }: { meal: Stored<"meals">; onEdit: () => void; onDeleted: () => void }) {
  const { remove, saving, error } = useSave("meals");
  const t = sumMacros(meal.items);
  return (
    <li className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold capitalize">{meal.mealType}</h3>
        <p className="text-sm tabular-nums text-muted">
          {fmt(t.kcal, 0)} kcal · P {fmt(t.proteinG)} · C {fmt(t.carbsG)} · F {fmt(t.fatG)}
        </p>
      </div>
      <ul className="mt-2 space-y-1 text-sm">
        {meal.items.map((i, n) => (
          <li key={n} className="flex justify-between gap-2">
            <span>
              {i.name} <span className="text-muted">· {fmt(i.quantity)} {i.unit}</span>
            </span>
            <span className="tabular-nums text-muted">{i.kcal} kcal</span>
          </li>
        ))}
      </ul>
      {meal.note && <p className="mt-2 text-sm text-muted">{meal.note}</p>}
      <FormMessages error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={onEdit}>Edit</Button>
        <DeleteButton disabled={saving} onConfirm={async () => (await remove(meal)) && onDeleted()} />
      </div>
    </li>
  );
}

/** Meals for one day, with totals against the day's target. Any day in the last 365 can be logged or edited. */
export function NutritionView() {
  const { today } = useProfile();
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;
  const meals = useRequest(date, loadMeals);
  const targets = useRequest("targets", loadTargets);
  const [editing, setEditing] = useState<Editing>(null);
  const [warnings, setWarnings] = useState<Warning[]>([]);

  const changeDay = (d: string) => {
    setPicked(d);
    setEditing(null);
    setWarnings([]);
  };

  if (!today || !date) return <PageLoading title="Nutrition" />;

  const target = targets.state.status === "success" ? targetFor(date, targets.state.data) : null;

  return (
    <>
      <PageHeader title="Nutrition" />
      <DayNav date={date} today={today} onChange={changeDay} />
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem] lg:items-start">
        <div className="space-y-4">
          {editing ? (
            <MealForm
              key={editing.draft.id}
              {...editing}
              today={today}
              onCancel={() => setEditing(null)}
              onSaved={(m, w) => {
                setEditing(null);
                setWarnings(w);
                if (m.localDate !== date) setPicked(m.localDate);
                else meals.reload();
              }}
            />
          ) : (
            <Button variant="primary" className="w-full sm:w-auto" onClick={() => { setWarnings([]); setEditing({ draft: newMealDraft(date, nowTime()) }); }}>
              Add meal
            </Button>
          )}
          <FormMessages warnings={warnings} />
          {meals.state.status === "error" ? (
            <Card>
              <ErrorState error={meals.state.error} onRetry={meals.reload} />
            </Card>
          ) : meals.state.status === "loading" ? (
            <div className="h-28 animate-pulse rounded-2xl bg-surface-2" aria-busy="true" aria-label="Loading meals" />
          ) : meals.state.data.length === 0 ? (
            <EmptyState>No meals logged for this day.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {[...meals.state.data]
                .sort((a, b) => MEAL_TYPES.indexOf(a.mealType) - MEAL_TYPES.indexOf(b.mealType) || a.occurredAt.localeCompare(b.occurredAt))
                .map((m) => (
                  <MealCard key={m.id} meal={m} onDeleted={meals.reload} onEdit={() => { setWarnings([]); setEditing({ draft: mealToDraft(m), version: m.version }); }} />
                ))}
            </ul>
          )}
        </div>
        <Card title="Day total" className={`lg:sticky lg:top-6 ${editing ? "" : "order-first lg:order-none"}`}>
          {meals.state.status === "success" ? (
            <>
              <Totals totals={sumMacros(meals.state.data.flatMap((m) => m.items))} target={target} />
              {!target && targets.state.status === "success" && <p className="mt-3 text-sm text-muted">Set targets under More to compare against a goal.</p>}
            </>
          ) : (
            <div className="h-24 animate-pulse rounded-xl bg-surface-2" />
          )}
        </Card>
      </div>
    </>
  );
}
