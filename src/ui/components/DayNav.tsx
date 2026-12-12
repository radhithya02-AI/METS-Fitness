"use client";

import { addDays, earliestLogDate } from "@/domain/time";
import { inputClass } from "./form";

function label(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

/** Steps through days inside the back-dating window: today and up to 365 days back. */
export function DayNav({ date, today, onChange }: { date: string; today: string; onChange: (date: string) => void }) {
  const min = earliestLogDate(today);
  const arrow = "inline-flex size-11 items-center justify-center rounded-xl border border-line text-lg hover:bg-surface-2 disabled:opacity-40";
  return (
    <div className="mb-4 flex items-center gap-2">
      <button type="button" className={arrow} aria-label="Previous day" disabled={date <= min} onClick={() => onChange(addDays(date, -1))}>
        ‹
      </button>
      <label className="flex flex-1 items-center gap-3 sm:flex-none">
        <span className="min-w-24 text-base font-semibold">{label(date, today)}</span>
        <input
          type="date"
          aria-label="Pick a day"
          className={`${inputClass} w-auto flex-1 sm:w-44 sm:flex-none`}
          value={date}
          min={min}
          max={today}
          onChange={(e) => e.target.value && e.target.value >= min && e.target.value <= today && onChange(e.target.value)}
        />
      </label>
      <button type="button" className={arrow} aria-label="Next day" disabled={date >= today} onClick={() => onChange(addDays(date, 1))}>
        ›
      </button>
    </div>
  );
}
