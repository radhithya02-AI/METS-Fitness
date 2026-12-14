"use client";

import { AlertTriangle, CircleCheck, Compass } from "lucide-react";
import type { Stored } from "@/domain/entities";
import { measuredTdee } from "@/domain/coaching/adaptive";
import { coachBrief, type Insight } from "@/domain/coaching/brief";
import { dayTarget } from "@/domain/coaching/day-target";
import { energyEstimate } from "@/domain/energy";
import { targetFor } from "@/domain/profile";
import { ok, type Result } from "@/domain/result";
import { addDays } from "@/domain/time";
import { activePlan, weekStart } from "@/domain/training/plan";
import { alignment, weekProgress } from "@/domain/training/progress";
import { api } from "../api-client";
import { stagger } from "../components/metric";
import { Skeleton } from "../components/states";
import { useRequest } from "../use-request";

/** Measured TDEE looks back 28 days; the brief's other parts need less. */
const LOOKBACK = 28;

type Data = { plans: Stored<"plans">[]; targets: Stored<"targets">[]; meals: Stored<"meals">[]; weights: Stored<"weights">[]; workouts: Stored<"workouts">[] };

async function load(today: string): Promise<Result<Data>> {
  const back = { from: addDays(today, -(LOOKBACK - 1)), to: today };
  const [plans, targets, meals, weights, workouts] = await Promise.all([api.plans.list(), api.targets.list(), api.meals.list(back), api.weights.list(back), api.workouts.list({ from: weekStart(today), to: today })]);
  if (!plans.ok) return plans;
  if (!targets.ok) return targets;
  if (!meals.ok) return meals;
  if (!weights.ok) return weights;
  if (!workouts.ok) return workouts;
  return ok({ plans: plans.value, targets: targets.value, meals: meals.value, weights: weights.value, workouts: workouts.value });
}

const TONE = {
  good: { icon: CircleCheck, color: "text-accent", ring: "border-accent/30" },
  nudge: { icon: Compass, color: "text-trend", ring: "border-trend/30" },
  warn: { icon: AlertTriangle, color: "text-carbs", ring: "border-carbs/40" },
} as const;

function Line({ insight, index }: { insight: Insight; index: number }) {
  const t = TONE[insight.tone];
  const Icon = t.icon;
  return (
    <li className={`rise flex gap-3 rounded-2xl border bg-surface-2/40 p-4 ${t.ring}`} style={stagger(index + 1)}>
      <Icon className={`mt-0.5 size-5 shrink-0 ${t.color}`} aria-hidden="true" />
      <div>
        <p className="font-semibold">{insight.title}</p>
        <p className="mt-1 text-sm text-muted">{insight.body}</p>
      </div>
    </li>
  );
}

/**
 * Today's coaching from the user's own logs, offline and free: the split day and its food target,
 * protein and calorie pacing for the hour, sessions, weight pace and measured energy use.
 */
export function CoachBrief({ today, profile }: { today: string; profile: Stored<"profile"> | null }) {
  const req = useRequest(today, load);
  if (req.state.status === "error") return null;
  const body =
    req.state.status !== "success" ? (
      <Skeleton />
    ) : (
      (() => {
        const { plans, targets, meals, weights, workouts } = req.state.data;
        const plan = activePlan(plans);
        const base = targetFor(today, targets);
        const todays = meals.filter((m) => m.localDate === today).flatMap((m) => m.items);
        const intake = { kcal: todays.reduce((s, i) => s + i.kcal, 0), proteinG: todays.reduce((s, i) => s + i.proteinG, 0) };
        const now = new Date();
        const latest = [...weights].sort((a, b) => a.localDate.localeCompare(b.localDate)).at(-1);
        const measured = measuredTdee(meals, weights, today);
        const insights = coachBrief({
          target: base && dayTarget(base, plan, today),
          hasPlan: Boolean(plan),
          intake,
          hour: now.getHours() + now.getMinutes() / 60,
          sessionDone: workouts.some((w) => w.localDate === today && w.status === "completed"),
          week: plan ? weekProgress(plan, workouts, today).days : [],
          pace: profile ? alignment({ profile, targets, meals, weights, today }).pace : "unknown",
          goalKgPerWeek: profile?.goalRateKgPerWeek ?? 0,
          tdee: measured && profile && latest ? { measured: measured.kcal, formula: energyEstimate(profile, latest.weightKg, today).tdeeKcal } : null,
        });
        return insights.length ? (
          <ul className="grid gap-2.5 @2xl:grid-cols-2">
            {insights.map((x, i) => (
              <Line key={x.id} insight={x} index={i} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Set your targets under More and the brief fills in.</p>
        );
      })()
    );
  return (
    <section className="card rise @container p-5 sm:col-span-2 xl:col-span-4" style={stagger(1)} aria-labelledby="brief-title" aria-busy={req.state.status === "loading"}>
      <h2 id="brief-title" className="eyebrow mb-4 flex items-center gap-2">
        <Compass aria-hidden="true" className="size-3.5 text-accent" />
        Coach brief · works offline
      </h2>
      {body}
    </section>
  );
}
