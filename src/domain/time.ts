import { z } from "zod";
import { fail, ok, type Result } from "./result";

const MAX_BACKDATE_DAYS = 365;
const DAY_MS = 86_400_000;

function isRealDate(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** A calendar day in the user's timezone, `YYYY-MM-DD`. Daily totals group by this. */
export const localDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD.")
  .refine(isRealDate, "Not a real calendar date.");

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const timezoneSchema = z.string().min(1).refine(isTimeZone, "Unknown timezone.");

/** UTC instant with an explicit offset, e.g. `2026-12-12T07:30:00Z`. */
export const instantSchema = z.iso.datetime({ offset: true });

export function toLocalDate(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}

export function addDays(localDate: string, days: number): string {
  return new Date(Date.parse(`${localDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from one local date to another (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(localDate: string): number {
  return new Date(`${localDate}T00:00:00Z`).getUTCDay();
}

/** The earliest day a log can be dated, given today in the user's timezone. */
export const earliestLogDate = (today: string): string => addDays(today, -MAX_BACKDATE_DAYS);

/** Back-dating guard: no later than today and at most MAX_BACKDATE_DAYS back, in the user's timezone. */
export function checkLogDate(localDate: string, timeZone: string, now: Date): Result<string> {
  const today = toLocalDate(now, timeZone);
  if (localDate > today) return fail("validation", "Entries can't be dated in the future.", { localDate: ["Pick today or an earlier day."] });
  if (localDate < earliestLogDate(today)) {
    return fail("validation", `Entries can be back-dated up to ${MAX_BACKDATE_DAYS} days.`, { localDate: ["Too far in the past."] });
  }
  return ok(localDate);
}

/** Whole years between a birth date and a day. */
export function ageOn(birthDate: string, localDate: string): number {
  const [by = 0, bm = 0, bd = 0] = birthDate.split("-").map(Number);
  const [y = 0, m = 0, d = 0] = localDate.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
