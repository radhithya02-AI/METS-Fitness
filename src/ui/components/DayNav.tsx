"use client";

import { addDays, earliestLogDate } from "@/domain/time";
import { formatDay } from "../forms";
import { inputClass } from "./form";

function label(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return formatDay(date, today);
}

/** Steps through days inside the back-dating window: today and up to 365 days back. */
export function DayNav({ date, today, onChange }: { date: string; today: string; onChange: (date: string) => void }) {
  const min = earliestLogDate(today);
  const arrow = "inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-line text-lg hover:bg-surface-2 disabled:opacity-40";
  return (
    <div className="mb-4 flex max-w-md items-center gap-2">
      <button type="button" className={arrow} aria-label="Previous day" disabled={date <= min} onClick={() => onChange(addDays(date, -1))}>
        ‹
      </button>
      <label className="flex min-w-0 flex-1 items-center gap-3">
        <span className="shrink-0 text-sm font-semibold sm:text-base">{label(date, today)}</span>
        <input
          type="date"
          aria-label="Pick a day"
          className={`${inputClass} w-auto min-w-0 flex-1 px-2!`}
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
