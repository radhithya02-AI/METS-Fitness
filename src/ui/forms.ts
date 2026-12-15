import { macroKcal } from "@/domain/profile";

/**
 * Form inputs hold strings; an empty or non-numeric field becomes undefined so the schema reports it.
 * A decimal comma ("72,5") is read as a point, since many phone keypads offer only a comma. A comma
 * before exactly three digits ("1,500") could be a thousands separator, so it is not accepted.
 */
export function num(value: string): number | undefined {
  const v = value.trim();
  if (v === "") return undefined;
  const n = Number(/^-?\d+,(\d{1,2}|\d{4,})$/.test(v) ? v.replace(",", ".") : v);
  return Number.isFinite(n) ? n : undefined;
}

/** Calories implied by macro fields (4/4/9), or undefined until all three are numbers. */
export function macroKcalOf(f: { proteinG: string; carbsG: string; fatG: string }): number | undefined {
  const [p, c, fat] = [num(f.proteinG), num(f.carbsG), num(f.fatG)];
  return p === undefined || c === undefined || fat === undefined ? undefined : Math.round(macroKcal(p, c, fat));
}

/** Shows a stored number in an input: empty for missing values. */
export const str = (value: number | undefined | null): string => (value === undefined || value === null ? "" : String(value));

/** An instant from a day and a wall-clock time on this device, e.g. ("2026-12-12", "07:30"). */
export function toInstant(localDate: string, time: string): string {
  const d = new Date(`${localDate}T${time || "12:00"}`);
  // A cleared date field gives an invalid date: return "" so validation flags the field instead of throwing.
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

/** Wall-clock `HH:MM` of an instant on this device. */
export function timeOf(instant: string): string {
  const d = new Date(instant);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** The current wall-clock time, for new entries. */
export const nowTime = (): string => timeOf(new Date().toISOString());

/** A day for people: "Sun, Dec 13" in the current year, "Jun 15, 1995" otherwise (order follows the locale). */
const THIS_YEAR = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
const OTHER_YEAR = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
export function formatDay(localDate: string, today?: string): string {
  const d = new Date(`${localDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return localDate;
  return (today?.slice(0, 4) === localDate.slice(0, 4) ? THIS_YEAR : OTHER_YEAR).format(d);
}

/** Compact number for display: up to one decimal, locale grouping. */
const formatters = new Map<number, Intl.NumberFormat>();
/** A number for display in the device locale, with at most `decimals` places. Formatters are reused (count-ups call this every frame). */
export function fmt(n: number, decimals = 1): string {
  let f = formatters.get(decimals);
  if (!f) formatters.set(decimals, (f = new Intl.NumberFormat(undefined, { maximumFractionDigits: decimals })));
  return f.format(n);
}

const COUNT_UNITS = new Set(["serving", "piece", "cup", "bowl", "slice", "scoop", "glass", "plate"]);

/** "2 pieces", "1 bowl", "150 g": a food amount with its unit, plural where English needs it. */
export function amountLabel(quantity: number, unit: string, decimals = 1): string {
  return `${fmt(quantity, decimals)} ${unit}${COUNT_UNITS.has(unit) && quantity !== 1 ? "s" : ""}`;
}
