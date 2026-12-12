import { round } from "@/domain/base";
import type { Habit } from "@/domain/habit";
import { newId } from "@/domain/ids";
import { cmToIn, displayWeight, inToCm, weightToKg } from "@/domain/units";
import type { WeightLog } from "@/domain/weight";
import { num, str, timeOf, toInstant } from "../forms";

type Units = "metric" | "imperial";

export type WeightDraft = { id: string; localDate: string; time: string; weight: string; bodyFatPct: string; waist: string; note: string };

export const newWeightDraft = (localDate: string, time: string): WeightDraft => ({ id: newId(), localDate, time, weight: "", bodyFatPct: "", waist: "", note: "" });

export const weightToDraft = (w: WeightLog, units: Units): WeightDraft => ({
  id: w.id,
  localDate: w.localDate,
  time: timeOf(w.occurredAt),
  weight: str(displayWeight(w.weightKg, units).value),
  bodyFatPct: str(w.bodyFatPct),
  waist: w.waistCm === undefined ? "" : str(units === "imperial" ? round(cmToIn(w.waistCm), 1) : w.waistCm),
  note: w.note ?? "",
});

export function draftToWeight(d: WeightDraft, units: Units): unknown {
  const weight = num(d.weight);
  const waist = num(d.waist);
  const bodyFat = num(d.bodyFatPct);
  return {
    id: d.id,
    localDate: d.localDate,
    occurredAt: toInstant(d.localDate, d.time),
    weightKg: weight === undefined ? undefined : weightToKg(weight, units),
    ...(bodyFat !== undefined && { bodyFatPct: bodyFat }),
    ...(waist !== undefined && { waistCm: units === "imperial" ? inToCm(waist) : waist }),
    ...(d.note.trim() && { note: d.note.trim() }),
  };
}

export type HabitDraft = { name: string; kind: Habit["kind"]; target: string; unit: string; scheduleType: Habit["schedule"]["type"]; days: number[]; times: string };

export const newHabitDraft = (): HabitDraft => ({ name: "", kind: "check", target: "", unit: "", scheduleType: "daily", days: [1, 2, 3, 4, 5], times: "3" });

export function draftToHabit(d: HabitDraft, id = newId()): unknown {
  const schedule =
    d.scheduleType === "daily" ? { type: "daily" } : d.scheduleType === "weekdays" ? { type: "weekdays", days: [...d.days].sort() } : { type: "times_per_week", times: num(d.times) };
  return {
    id,
    name: d.name,
    kind: d.kind,
    ...(d.kind !== "check" && { target: num(d.target), ...(d.unit.trim() && { unit: d.unit.trim() }) }),
    schedule,
    archivedAt: null,
  };
}
