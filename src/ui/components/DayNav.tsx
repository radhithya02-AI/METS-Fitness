"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, earliestLogDate } from "@/domain/time";
import { formatDay } from "../forms";

function label(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return formatDay(date, today);
}

/** Steps through days inside the back-dating window: today and up to 365 days back. */
export function DayNav({ date, today, onChange }: { date: string; today: string; onChange: (date: string) => void }) {
  const min = earliestLogDate(today);
  const arrow = "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-ink active:scale-95 disabled:opacity-30";
  return (
    <div className="rise mb-5 flex max-w-md items-center gap-1 rounded-full border border-line bg-surface p-1 [--i:1]">
      <button type="button" className={arrow} aria-label="Previous day" disabled={date <= min} onClick={() => onChange(addDays(date, -1))}>
        <ChevronLeft aria-hidden="true" className="size-5" />
      </button>
      <label className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 pl-1 text-sm font-bold sm:text-base">{label(date, today)}</span>
        <input
          type="date"
          aria-label="Pick a day"
          className="min-h-11 w-auto min-w-0 flex-1 rounded-full bg-transparent px-2 font-mono text-sm text-muted focus:text-ink focus:outline-none"
          value={date}
          min={min}
          max={today}
          onChange={(e) => e.target.value && e.target.value >= min && e.target.value <= today && onChange(e.target.value)}
        />
      </label>
      <button type="button" className={arrow} aria-label="Next day" disabled={date >= today} onClick={() => onChange(addDays(date, 1))}>
        <ChevronRight aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}
