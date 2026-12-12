import type { Habit } from "@/domain/habit";
import { newId } from "@/domain/ids";
import { displayLength, lengthToCm, weightForInput, weightToKg, type UnitSystem } from "@/domain/units";
import type { WeightLog } from "@/domain/weight";
import { num, str, timeOf, toInstant } from "../forms";


export type WeightDraft = { id: string; localDate: string; time: string; weight: string; bodyFatPct: string; waist: string; note: string };

export const newWeightDraft = (localDate: string, time: string): WeightDraft => ({ id: newId(), localDate, time, weight: "", bodyFatPct: "", waist: "", note: "" });

export const weightToDraft = (w: WeightLog, units: UnitSystem): WeightDraft => ({
  id: w.id,
  localDate: w.localDate,
  time: timeOf(w.occurredAt),
  weight: str(weightForInput(w.weightKg, units)),
  bodyFatPct: str(w.bodyFatPct),
  waist: w.waistCm === undefined ? "" : str(displayLength(w.waistCm, units)),
  note: w.note ?? "",
});

export function draftToWeight(d: WeightDraft, units: UnitSystem): unknown {
  const weight = num(d.weight);
  const waist = num(d.waist);
  const bodyFat = num(d.bodyFatPct);
  return {
    id: d.id,
    localDate: d.localDate,
    occurredAt: toInstant(d.localDate, d.time),
    weightKg: weight === undefined ? undefined : weightToKg(weight, units),
    ...(bodyFat !== undefined && { bodyFatPct: bodyFat }),
    ...(waist !== undefined && { waistCm: lengthToCm(waist, units) }),
    ...(d.note.trim() && { note: d.note.trim() }),
  };
}

export type HabitDraft = { id: string; name: string; kind: Habit["kind"]; target: string; unit: string; scheduleType: Habit["schedule"]["type"]; days: number[]; times: string };

export const newHabitDraft = (): HabitDraft => ({ id: newId(), name: "", kind: "check", target: "", unit: "", scheduleType: "daily", days: [1, 2, 3, 4, 5], times: "3" });

export function draftToHabit(d: HabitDraft): unknown {
  const schedule =
    d.scheduleType === "daily" ? { type: "daily" } : d.scheduleType === "weekdays" ? { type: "weekdays", days: [...d.days].sort() } : { type: "times_per_week", times: num(d.times) };
  return {
    id: d.id,
    name: d.name,
    kind: d.kind,
    ...(d.kind !== "check" && { target: num(d.target), ...(d.unit.trim() && { unit: d.unit.trim() }) }),
    schedule,
    archivedAt: null,
  };
}
