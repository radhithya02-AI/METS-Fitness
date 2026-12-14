"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { closeTheGap, nextMealGap, type Diet } from "@/domain/coaching/gap";
import type { MacroTotals } from "@/domain/meal";
import { fmt } from "../forms";
import { stagger } from "../components/metric";

const DIETS: { id: Diet; label: string }[] = [
  { id: "veg", label: "Veg" },
  { id: "eggetarian", label: "Egg" },
  { id: "any", label: "Any" },
];
const KEY = "mets.diet";

/**
 * "Close the gap": food ideas that fit what's left of today's targets, ranked by how well they fill it,
 * with protein first. Offline, from the METS food table. The diet filter is remembered on this device.
 */
export function GapCloser({ remaining, onLog }: { remaining: MacroTotals; onLog: (text: string) => void }) {
  const [diet, setDiet] = useState<Diet>("any");
  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    if (saved === "veg" || saved === "eggetarian" || saved === "any") setDiet(saved);
  }, []);
  const now = new Date();
  const meal = nextMealGap(remaining, now.getHours() + now.getMinutes() / 60);
  const ideas = closeTheGap(meal, diet);
  if (ideas.length === 0) return null;
  return (
    <div className="mt-5 border-t border-line pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Close the gap</p>
        <div className="flex gap-1" role="group" aria-label="Diet">
          {DIETS.map((d) => (
            <button
              key={d.id}
              type="button"
              aria-pressed={diet === d.id}
              className={`min-h-8 rounded-full border px-2.5 text-xs font-semibold ${diet === d.id ? "border-accent bg-accent-soft text-accent" : "border-line text-muted"}`}
              onClick={() => {
                setDiet(d.id);
                localStorage.setItem(KEY, d.id);
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-3 text-xs text-muted">
        {fmt(Math.max(0, remaining.kcal), 0)} kcal and {fmt(Math.max(0, remaining.proteinG), 0)} g protein left today. For your next meal, about {fmt(Math.max(0, meal.kcal), 0)} kcal and {fmt(Math.max(0, meal.proteinG), 0)} g protein:
      </p>
      <ul className="space-y-2">
        {ideas.map((idea, i) => (
          <li key={idea.text} className="rise flex items-center justify-between gap-3 rounded-2xl bg-surface-2/60 p-3" style={stagger(i)}>
            <div className="min-w-0">
              <p className="text-sm font-medium first-letter:uppercase">{idea.text}</p>
              <p className="font-mono text-2xs text-muted">
                {idea.nutrition.kcal} kcal · <span className="text-protein">{fmt(idea.nutrition.proteinG, 0)} g protein</span> · {idea.fit}% fit
              </p>
            </div>
            <button type="button" aria-label={`Log ${idea.text}`} className="grid size-10 shrink-0 place-items-center rounded-full border border-line hover:border-accent hover:text-accent" onClick={() => onLog(idea.text)}>
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
