import { round } from "../base";
import type { MealEntry } from "../meal";
import { targetFor, type NutritionTarget, type UserProfile } from "../profile";
import { addDays, daysBetween } from "../time";
import { dailyWeights, type WeightLog } from "../weight";
import { sessionTotals, type WorkoutSession } from "../workout";
import { planDayOn, weekStart, type TrainingPlan } from "./plan";

type Done = Pick<WorkoutSession, "localDate" | "status">;

/** Days with at least one completed workout. Two sessions on one day count once against the plan. */
const doneDays = (workouts: readonly Done[]) => new Set(workouts.filter((w) => w.status === "completed").map((w) => w.localDate));

type WeekDay = { localDate: string; key: string | null; name: string | null; done: boolean; isToday: boolean; isPast: boolean };

/** This week, Monday first: what's planned each day and what's been done. */
export function weekProgress(plan: Pick<TrainingPlan, "schedule" | "days">, workouts: readonly Done[], today: string) {
  const done = doneDays(workouts);
  const monday = weekStart(today);
  const days: WeekDay[] = plan.schedule.map((_, i) => {
    const localDate = addDays(monday, i);
    const day = planDayOn(plan, localDate);
    return { localDate, key: day?.key ?? null, name: day?.name ?? null, done: done.has(localDate), isToday: localDate === today, isPast: localDate < today };
  });
  const planned = days.filter((d) => d.key).length;
  const completed = days.filter((d) => d.key && d.done).length;
  // Sessions on rest days still count as work done, up to the plan.
  const extra = days.filter((d) => !d.key && d.done).length;
  return { days, planned, completed: Math.min(planned, completed + extra) };
}

type AdherenceWeek = { weekStart: string; planned: number; done: number };

/**
 * Sessions done against sessions planned, per week, for the last `weeks` weeks up to today. Days before
 * the plan started and after today aren't counted. A week's done count is capped at its plan.
 */
export function adherence(plan: Pick<TrainingPlan, "schedule" | "days" | "startedOn">, workouts: readonly Done[], today: string, weeks = 4) {
  const done = doneDays(workouts);
  const out: AdherenceWeek[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const start = addDays(weekStart(today), -7 * w);
    let planned = 0;
    let did = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      if (d < plan.startedOn || d > today) continue;
      if (planDayOn(plan, d)) planned++;
      if (done.has(d)) did++;
    }
    out.push({ weekStart: start, planned, done: Math.min(planned, did) });
  }
  const planned = out.reduce((s, w) => s + w.planned, 0);
  const did = out.reduce((s, w) => s + w.done, 0);
  return { weeks: out, planned, done: did, pct: planned ? Math.round((did / planned) * 100) : null };
}

export type VolumeWeek = { weekStart: string; volumeKg: number; workingSets: number; sessions: number };

/** Strength volume and working sets per week, oldest first, for the volume trend. */
export function weeklyVolume(workouts: readonly WorkoutSession[], today: string, weeks = 8): VolumeWeek[] {
  const first = addDays(weekStart(today), -7 * (weeks - 1));
  const out: VolumeWeek[] = Array.from({ length: weeks }, (_, i) => ({ weekStart: addDays(first, 7 * i), volumeKg: 0, workingSets: 0, sessions: 0 }));
  for (const w of workouts) {
    if (w.status !== "completed" || w.localDate < first || w.localDate > today) continue;
    const week = out[Math.floor(daysBetween(first, w.localDate) / 7)]!;
    const t = sessionTotals(w);
    week.volumeKg = round(week.volumeKg + t.volumeKg, 1);
    week.workingSets += t.workingSets;
    week.sessions++;
  }
  return out;
}

/**
 * Volume of the last two full weeks against the two before them, in percent: positive when rising. The
 * current week is left out because it isn't finished. Null without volume in the earlier pair.
 */
export function volumeTrendPct(weeks: readonly VolumeWeek[]): number | null {
  const full = weeks.slice(0, -1);
  const sum = (ws: readonly VolumeWeek[]) => ws.reduce((s, w) => s + w.volumeKg, 0);
  const after = sum(full.slice(-2));
  const before = sum(full.slice(-4, -2));
  return before > 0 ? Math.round(((after - before) / before) * 100) : null;
}

export type Alignment = {
  /** Days in the window with at least one meal logged. */
  loggedDays: number;
  avgKcal: number | null;
  avgProteinG: number | null;
  target: Pick<NutritionTarget, "kcal" | "proteinG"> | null;
  kcalPct: number | null;
  proteinPct: number | null;
  /** Weight change per week over the window (least-squares slope), kg; null without readings 6+ days apart. */
  weightKgPerWeek: number | null;
  goalKgPerWeek: number;
  pace: "on_pace" | "too_fast" | "too_slow" | "wrong_way" | "unknown";
};

const PACE_TOLERANCE_KG = 0.15;

/**
 * How eating and body weight line up with the targets over the last `days` days (today included):
 * average calories and protein on logged days against the target in force today, and the weight trend
 * against the profile's weekly goal rate.
 */
export function alignment(args: { profile: Pick<UserProfile, "goalRateKgPerWeek">; targets: readonly NutritionTarget[]; meals: readonly Pick<MealEntry, "localDate" | "items">[]; weights: readonly WeightLog[]; today: string; days?: number }): Alignment {
  const days = args.days ?? 14;
  const from = addDays(args.today, -(days - 1));
  const perDay = new Map<string, { kcal: number; proteinG: number }>();
  for (const m of args.meals) {
    if (m.localDate < from || m.localDate > args.today) continue;
    const d = perDay.get(m.localDate) ?? { kcal: 0, proteinG: 0 };
    for (const i of m.items) {
      d.kcal += i.kcal;
      d.proteinG += i.proteinG;
    }
    perDay.set(m.localDate, d);
  }
  const logged = [...perDay.values()];
  const avg = (k: "kcal" | "proteinG") => (logged.length ? round(logged.reduce((s, d) => s + d[k], 0) / logged.length, 0) : null);
  const avgKcal = avg("kcal");
  const avgProteinG = avg("proteinG");
  const target = targetFor(args.today, args.targets);
  const weightKgPerWeek = weeklySlope(dailyWeights(args.weights.filter((w) => w.localDate >= from && w.localDate <= args.today)));
  const goal = args.profile.goalRateKgPerWeek;
  return {
    loggedDays: logged.length,
    avgKcal,
    avgProteinG,
    target: target && { kcal: target.kcal, proteinG: target.proteinG },
    kcalPct: target && avgKcal !== null ? Math.round((avgKcal / target.kcal) * 100) : null,
    proteinPct: target && avgProteinG !== null ? Math.round((avgProteinG / target.proteinG) * 100) : null,
    weightKgPerWeek,
    goalKgPerWeek: goal,
    pace: paceOf(weightKgPerWeek, goal),
  };
}

const MIN_SPAN_DAYS = 6;

/** Least-squares slope of daily weights, kg per week. Needs readings at least 6 days apart. */
function weeklySlope(daily: ReadonlyMap<string, number>): number | null {
  const points = [...daily].map(([d, kg]) => ({ x: daysBetween([...daily.keys()][0]!, d), y: kg }));
  if (points.length < 2 || points.at(-1)!.x < MIN_SPAN_DAYS) return null;
  const mx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const my = points.reduce((s, p) => s + p.y, 0) / points.length;
  const sxy = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0);
  const sxx = points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  return round((sxy / sxx) * 7, 2);
}

function paceOf(actual: number | null, goal: number): Alignment["pace"] {
  if (actual === null) return "unknown";
  if (Math.abs(actual - goal) <= PACE_TOLERANCE_KG) return "on_pace";
  if (goal !== 0 && Math.sign(actual) !== Math.sign(goal) && Math.abs(actual) > PACE_TOLERANCE_KG) return "wrong_way";
  if (goal === 0) return "too_fast";
  return Math.abs(actual) > Math.abs(goal) ? "too_fast" : "too_slow";
}
