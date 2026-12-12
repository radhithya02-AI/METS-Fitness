import { macroKcal } from "@/domain/profile";

/** Form inputs hold strings; an empty or non-numeric field becomes undefined so the schema reports it. */
export function num(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const n = Number(value);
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
  return new Date(`${localDate}T${time || "12:00"}`).toISOString();
}

/** Wall-clock `HH:MM` of an instant on this device. */
export function timeOf(instant: string): string {
  const d = new Date(instant);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** The current wall-clock time, for new entries. */
export const nowTime = (): string => timeOf(new Date().toISOString());

/** Compact number for display: up to one decimal, locale grouping. */
export const fmt = (n: number, decimals = 1): string => n.toLocaleString(undefined, { maximumFractionDigits: decimals });
