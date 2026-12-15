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
import { amountLabel, fmt, nowTime, timeOf } from "../forms";
import { HueDot, Meter } from "../components/metric";
import { hueColor, MACROS, progressOf } from "../macros";
import { useRequest } from "../use-request";
import { useSave } from "../use-save";
import { useProfile } from "../use-profile";
import { MealForm } from "./MealForm";
import { MEAL_TYPES, mealToDraft, newMealDraft, withCalculatedItems, type MealDraft } from "./meal-draft";
import { GapCloser } from "./GapCloser";
import { dayTarget } from "@/domain/coaching/day-target";
import { parseMeal } from "@/domain/nutrition/parse";
import { activePlan } from "@/domain/training/plan";

const loadMeals = (date: string) => api.meals.list({ from: date, to: date });
const loadTargets = () => api.targets.list();
const loadPlans = () => api.plans.list();

type Editing = { draft: MealDraft; version?: number } | null;

function MacroBar({ m, value, target, index }: { m: (typeof MACROS)[number]; value: number; target?: number; index: number }) {
  const over = target !== undefined && value > target;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="eyebrow flex items-center gap-1.5">
          <HueDot color={hueColor(m.hue)} />
          {m.label}
        </span>
        <span className="font-numeric text-xl">
          <span className={over ? "text-danger" : ""}>{fmt(value, 0)}</span>
          <span className="unit ml-1 text-xs">
            {target !== undefined && `/ ${fmt(target, 0)} `}
            {m.unit}
          </span>
        </span>
      </div>
      {target !== undefined && (
        <Meter className="mt-2 h-2" share={progressOf(value, target)} color={over ? "var(--color-danger)" : hueColor(m.hue)} index={index} label={{ name: m.label, value, max: target }} />
      )}
    </div>
  );
}

function Totals({ totals, target }: { totals: MacroTotals; target: MacroTotals | null }) {
  return (
    <div className="grid gap-5 @md:grid-cols-2 lg:@md:grid-cols-1">
      {MACROS.map((m, i) => (
        <MacroBar key={m.key} m={m} index={i} value={totals[m.key]} target={target?.[m.key]} />
      ))}
    </div>
  );
}

function MealCard({ meal, onEdit, onDeleted }: { meal: Stored<"meals">; onEdit: () => void; onDeleted: () => void }) {
  const { remove, saving, error } = useSave("meals");
  const t = sumMacros(meal.items);
  return (
    <li className="card lift scroll-in p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h3 className="font-display text-xl capitalize">{meal.mealType}</h3>
          <p className="eyebrow mt-1">{timeOf(meal.occurredAt)}</p>
        </div>
        <p className="font-numeric text-3xl leading-none">
          {fmt(t.kcal, 0)}
          <span className="unit ml-1 text-xs">kcal</span>
        </p>
      </div>
      <ul className="mt-3 flex flex-wrap gap-1.5 font-mono text-2xs" aria-label="Macros">
        {MACROS.slice(1).map((m) => (
          <li key={m.key} className="rounded-full border border-line px-2.5 py-1" style={{ color: hueColor(m.hue) }}>
            {m.label[0]} {fmt(t[m.key])}g
          </li>
        ))}
      </ul>
      <ul className="mt-4 divide-y divide-line text-sm">
        {meal.items.map((i, n) => (
          <li key={n} className="flex justify-between gap-2 py-2">
            <span>
              {i.name} <span className="text-muted">· {amountLabel(i.quantity, i.unit)}</span>
            </span>
            <span className="font-mono text-xs text-muted">{i.kcal} kcal</span>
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
  const plans = useRequest("plans", loadPlans);
  const [editing, setEditing] = useState<Editing>(null);
  const [warnings, setWarnings] = useState<Warning[]>([]);

  const changeDay = (d: string) => {
    setPicked(d);
    setEditing(null);
    setWarnings([]);
  };

  if (!today || !date) return <PageLoading title="Nutrition" />;

  const base = targets.state.status === "success" ? targetFor(date, targets.state.data) : null;
  // Split-aware: training days carry more carbs, rest days fewer, same weekly total.
  const day = base && dayTarget(base, plans.state.status === "success" ? activePlan(plans.state.data) : null, date);
  const target = day && { kcal: day.kcal, proteinG: day.proteinG, carbsG: day.carbsG, fatG: day.fatG };
  const totals = meals.state.status === "success" ? sumMacros(meals.state.data.flatMap((m) => m.items)) : null;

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
            <div className="h-28 skeleton rounded-3xl" aria-busy="true" aria-label="Loading meals" />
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
        <Card
          title="Day total"
          actions={day && day.kind !== "flat" ? <span className={`eyebrow rounded-full border px-2.5 py-1 ${day.kind === "training" ? "border-accent/40 text-accent" : ""}`}>{day.kind === "training" ? `${day.dayName} · +${day.carbShiftG} g carbs` : `Rest day · ${day.carbShiftG} g carbs`}</span> : undefined}
          className={`lg:sticky lg:top-10 ${editing ? "" : "order-first lg:order-none"}`}
        >
          {totals ? (
            <>
              <Totals totals={totals} target={target} />
              {target && date === today && !editing && (
                <GapCloser
                  remaining={{ kcal: target.kcal - totals.kcal, proteinG: target.proteinG - totals.proteinG, carbsG: target.carbsG - totals.carbsG, fatG: target.fatG - totals.fatG }}
                  onLog={(text) => { setWarnings([]); setEditing({ draft: withCalculatedItems(newMealDraft(date, nowTime()), parseMeal(text)) }); }}
                />
              )}
              {!target && targets.state.status === "success" && <p className="mt-3 text-sm text-muted">Set targets under More to compare against a goal.</p>}
            </>
          ) : (
            <div className="h-24 skeleton" />
          )}
        </Card>
      </div>
    </>
  );
}
