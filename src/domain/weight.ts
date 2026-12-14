import { z } from "zod";
import { fixed, logFields, round } from "./base";
import type { Warning } from "./result";
import { addDays, daysBetween } from "./time";

export const weightLogInput = z.object({
  ...logFields,
  weightKg: fixed(25, 350, 2),
  bodyFatPct: fixed(2, 70, 1).optional(),
  waistCm: fixed(30, 300, 1).optional(),
  note: z.string().max(200).optional(),
});
export type WeightLog = z.output<typeof weightLogInput>;

const DAILY_JUMP_KG = 2;
export const TREND_WINDOW_DAYS = 7;

/** One value per day: the earliest reading, since morning weigh-ins are the most comparable. */
export function dailyWeights(logs: readonly WeightLog[]): Map<string, number> {
  const earliest = new Map<string, WeightLog>();
  for (const log of logs) {
    const cur = earliest.get(log.localDate);
    if (!cur || log.occurredAt < cur.occurredAt) earliest.set(log.localDate, log);
  }
  return new Map([...earliest].sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, l]) => [d, l.weightKg]));
}

/** Trailing 7-day average of daily values ending on `localDate`, or null with no readings in the window. */
export function trendOn(localDate: string, daily: ReadonlyMap<string, number>): number | null {
  const from = addDays(localDate, -(TREND_WINDOW_DAYS - 1));
  const values = [...daily].filter(([d]) => d >= from && d <= localDate).map(([, v]) => v);
  return values.length ? round(values.reduce((a, b) => a + b, 0) / values.length, 2) : null;
}

/** Asks for confirmation when the new reading is more than 2 kg away from the previous day's. */
export function weightWarnings(log: WeightLog, daily: ReadonlyMap<string, number>): Warning[] {
  const previous = daily.get(addDays(log.localDate, -1));
  return previous !== undefined && Math.abs(log.weightKg - previous) > DAILY_JUMP_KG
    ? [{ code: "weight_jump", path: "weightKg", message: `That's ${round(Math.abs(log.weightKg - previous), 1)} kg from yesterday. Is it right?` }]
    : [];
}

export type WeightPoint = { localDate: string; kg: number; trendKg: number };

/** Daily weights with their 7-day trend, oldest first, for the progress chart. */
export function weightSeries(logs: readonly WeightLog[]): WeightPoint[] {
  const daily = dailyWeights(logs);
  return [...daily].map(([localDate, kg]) => ({ localDate, kg, trendKg: trendOn(localDate, daily) ?? kg }));
}

/** Change in trend weight between the first and last points, or null with fewer than two days. */
export function trendChangeKg(series: readonly WeightPoint[]): number | null {
  return series.length > 1 ? round(series.at(-1)!.trendKg - series[0]!.trendKg, 2) : null;
}

/** Least-squares slope of daily weights in kg per day, or null unless the readings span `minSpanDays`. */
export function slopeKgPerDay(daily: ReadonlyMap<string, number>, minSpanDays: number): number | null {
  const first = daily.keys().next().value;
  if (first === undefined) return null;
  const points = [...daily].map(([d, kg]) => ({ x: daysBetween(first, d), y: kg }));
  if (points.length < 2 || points.at(-1)!.x < minSpanDays) return null;
  const mx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const my = points.reduce((s, p) => s + p.y, 0) / points.length;
  const sxy = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0);
  const sxx = points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  return sxy / sxx;
}
