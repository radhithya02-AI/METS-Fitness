import { z } from "zod";
import { idSchema, text } from "./base";
import { fail, ok, type Result } from "./result";
import { addDays, dayOfWeek, instantSchema, localDateSchema } from "./time";

const schedule = z.discriminatedUnion("type", [
  z.object({ type: z.literal("daily") }),
  z.object({
    type: z.literal("weekdays"),
    /** 0 = Sunday … 6 = Saturday. */
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7).refine((d) => new Set(d).size === d.length, "Each day once."),
  }),
  z.object({ type: z.literal("times_per_week"), times: z.number().int().min(1).max(7) }),
]);

export const habitKindSchema = z.enum(["check", "count", "duration"]);

export const habitInput = z
  .object({
    id: idSchema,
    name: text(1, 60),
    kind: habitKindSchema,
    target: z.number().positive().max(100_000).optional(),
    unit: text(1, 20).optional(),
    schedule,
    archivedAt: instantSchema.nullable().default(null),
  })
  .superRefine((h, ctx) => {
    if (h.kind !== "check" && h.target === undefined) ctx.addIssue({ code: "custom", path: ["target"], message: "Count and duration habits need a target." });
  });
export type Habit = z.output<typeof habitInput>;

/** The unit a habit is counted in; duration habits default to minutes. */
export const habitUnit = (h: { kind: Habit["kind"]; unit?: string | undefined }): string => h.unit ?? (h.kind === "duration" ? "min" : "");

export const habitLogInput = z.object({
  id: idSchema,
  habitId: idSchema,
  localDate: localDateSchema,
  value: z.number().min(0).max(100_000),
});
export type HabitLog = z.output<typeof habitLogInput>;

export function checkHabitLogValue(habit: Habit, log: HabitLog): Result<HabitLog> {
  if (habit.archivedAt) return fail("validation", "This habit is archived.");
  if (habit.kind === "check" && log.value !== 0 && log.value !== 1) return fail("validation", "A check habit is done (1) or not (0).", { value: ["Use 0 or 1."] });
  return ok(log);
}

/** Whether the habit is scheduled on a day. Times-per-week habits can be done any day. */
export function isDueOn(habit: Habit, localDate: string): boolean {
  return habit.schedule.type !== "weekdays" || habit.schedule.days.includes(dayOfWeek(localDate));
}

export function isComplete(habit: Habit, value: number): boolean {
  return habit.kind === "check" ? value >= 1 : value >= (habit.target ?? Infinity);
}

export type HabitDay = { localDate: string; due: boolean; value: number; complete: boolean };

/** The habit's last `days` days ending on `endDate`, oldest first, for a streak strip. */
export function habitDays(habit: Habit, logs: readonly HabitLog[], endDate: string, days = 7): HabitDay[] {
  const values = new Map(logs.filter((l) => l.habitId === habit.id).map((l) => [l.localDate, l.value]));
  return Array.from({ length: days }, (_, i) => {
    const localDate = addDays(endDate, i - days + 1);
    const value = values.get(localDate) ?? 0;
    return { localDate, due: isDueOn(habit, localDate), value, complete: isComplete(habit, value) };
  });
}
