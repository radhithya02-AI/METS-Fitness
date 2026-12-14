"use client";

import { ChevronDown, Plus, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { newId } from "@/domain/ids";
import { customFood, parseMeal, type ParsedLine, type ParsedMeal } from "@/domain/nutrition/parse";
import { api } from "../api-client";
import { Button, Field, FormMessages, inputClass } from "../components/form";
import { HueDot } from "../components/metric";
import { fmt, num } from "../forms";
import { useRequest } from "../use-request";
import { useSave } from "../use-save";

const loadFoods = () => api.foods.list();

const TOTALS = [
  ["kcal", "kcal", "var(--color-kcal)", 0],
  ["proteinG", "protein", "var(--color-protein)", 1],
  ["carbsG", "carbs", "var(--color-carbs)", 1],
  ["fatG", "fat", "var(--color-fat)", 1],
] as const;

const amountOf = (l: ParsedLine) => (l.unit === "g" || l.unit === "ml" ? `${fmt(l.quantity, 0)} ${l.unit}` : `${fmt(l.quantity, 2)} ${l.unit}${l.quantity === 1 ? "" : "s"} · ${fmt(l.grams, 0)} g`);

function Line({ l, nested = false }: { l: ParsedLine; nested?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <li className={nested ? "py-1.5 pl-4 text-xs" : "py-2.5"}>
      <div className="flex items-baseline justify-between gap-3">
        <p className={nested ? "text-muted" : "font-semibold"}>{l.name}</p>
        <p className="shrink-0 font-mono text-xs tabular-nums text-ink">{l.kcal} kcal</p>
      </div>
      <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="font-mono text-2xs text-muted">{amountOf(l)}</p>
        <p className="font-mono text-2xs tabular-nums">
          <span className="text-protein">{fmt(l.proteinG)} P</span>
          <span className="ml-2 text-carbs">{fmt(l.carbsG)} C</span>
          <span className="ml-2 text-fat">{fmt(l.fatG)} F</span>
        </p>
      </div>
      {l.assumption && <p className="mt-1 text-2xs text-muted">{l.assumption}</p>}
      {l.parts && (
        <>
          <button type="button" className="mt-1 inline-flex items-center gap-1 text-2xs font-semibold text-accent" aria-expanded={open} onClick={() => setOpen(!open)}>
            <ChevronDown className={`size-3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
            {open ? "Hide" : "Show"} {l.parts.length} ingredients
          </button>
          {open && (
            <ul className="mt-1 divide-y divide-line/60 border-l border-line">
              {l.parts.map((p, i) => (
                <Line key={i} l={p} nested />
              ))}
            </ul>
          )}
        </>
      )}
    </li>
  );
}

/** Saves a label's numbers as the user's own food, so the calculator knows it next time. */
function MyFoodForm({ name: initialName, onSaved, onCancel }: { name: string; onSaved: () => void; onCancel: () => void }) {
  const [id] = useState(newId);
  const [f, setF] = useState({ name: initialName, kcal: "", proteinG: "", carbsG: "", fatG: "", pieceGrams: "" });
  const { save, saving, error, fieldError } = useSave("foods");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function submit() {
    const pieceGrams = num(f.pieceGrams);
    const r = await save({ id, name: f.name, aliases: [], per100g: { kcal: num(f.kcal), proteinG: num(f.proteinG), carbsG: num(f.carbsG), fatG: num(f.fatG) }, ...(pieceGrams !== undefined && { pieceGrams }) });
    if (r.ok) onSaved();
  }
  const fields = [
    ["kcal", "kcal / 100 g"],
    ["proteinG", "Protein / 100 g"],
    ["carbsG", "Carbs / 100 g"],
    ["fatG", "Fat / 100 g"],
  ] as const;
  return (
    <div className="mt-3 space-y-3 rounded-2xl border border-line bg-surface p-4">
      <p className="text-sm font-semibold">Save as my food</p>
      <div className="grid grid-cols-2 gap-3 @lg:grid-cols-3">
        <Field id={`${id}-name`} label="Name" error={fieldError("name")} className="col-span-2 @lg:col-span-1">
          {(p) => <input {...p} aria-invalid={p.invalid} className={inputClass} value={f.name} onChange={set("name")} />}
        </Field>
        {fields.map(([k, label]) => (
          <Field key={k} id={`${id}-${k}`} label={label} error={fieldError(`per100g.${k}`)}>
            {(p) => <input {...p} aria-invalid={p.invalid} inputMode="decimal" className={inputClass} value={f[k]} onChange={set(k)} />}
          </Field>
        ))}
        <Field id={`${id}-piece`} label="One piece, g (optional)" error={fieldError("pieceGrams")}>
          {(p) => <input {...p} aria-invalid={p.invalid} inputMode="decimal" className={inputClass} value={f.pieceGrams} onChange={set("pieceGrams")} />}
        </Field>
      </div>
      {fieldError("per100g")?.map((m) => (
        <p key={m} className="text-xs text-danger">
          {m}
        </p>
      ))}
      {!error?.fieldErrors && <FormMessages error={error} />}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={submit} disabled={saving}>
          {saving ? "Saving…" : "Save food"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/**
 * Offline meal calculator: type a meal or a recipe and see calories and macros per ingredient and in
 * total, computed on the device from the METS food table and the user's own foods. Adding puts each
 * food in the form as an editable row; changing an amount there rescales its nutrients.
 */
export function MealCalculator({ id, onAdd }: { id: string; onAdd: (meal: ParsedMeal) => void }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const foods = useRequest("foods", loadFoods);
  const mine = useMemo(() => (foods.state.status === "success" ? foods.state.data.map(customFood) : []), [foods.state]);
  const meal = useMemo(() => (text.trim() ? parseMeal(text, mine) : null), [text, mine]);
  const has = meal && meal.lines.length > 0;

  return (
    <div className="@container space-y-3 rounded-2xl border border-accent/40 bg-accent-soft/40 p-4">
      <Field id={id} label="Calculate from ingredients" hint="Works offline. Try a dish name, a list, or a recipe with a colon.">
        {(p) => (
          <textarea
            {...p}
            rows={2}
            maxLength={1000}
            className={`${inputClass} py-2`}
            placeholder="Soya bhurji: 80g soya chunks, 1 onion, 1 tomato, 1 tsp oil"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter adds the result; Shift+Enter starts a new line. Never submits the meal form.
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (has) {
                  onAdd(meal);
                  setText("");
                }
              }
            }}
          />
        )}
      </Field>

      {meal && (
        <div aria-live="polite" className="rounded-2xl bg-surface p-4">
          {meal.title && <p className="eyebrow mb-1">{meal.title}</p>}
          {has ? (
            <>
              <ul className="divide-y divide-line">
                {meal.lines.map((l, i) => (
                  <Line key={`${l.ref}-${i}`} l={l} />
                ))}
              </ul>
              <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-3 border-t border-line pt-3 @md:grid-cols-4">
                {TOTALS.map(([k, label, color, d]) => (
                  <div key={k} className="flex flex-col-reverse gap-1">
                    <dt className="eyebrow flex items-center gap-1.5">
                      <HueDot color={color} />
                      {label}
                    </dt>
                    <dd className="font-numeric text-xl leading-none sm:text-2xl">
                      {fmt(meal.totals[k], d)}
                      {k !== "kcal" && <span className="unit ml-0.5 text-xs">g</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p className="text-sm text-muted">No foods recognised yet.</p>
          )}
          {meal.unmatched.length > 0 && (
            <div className="mt-3 space-y-2 rounded-xl border border-carbs/40 bg-carbs/10 p-3 text-sm">
              <p>Not in the food table, so not counted:</p>
              <ul className="flex flex-wrap gap-2">
                {meal.unmatched.map((u) => (
                  <li key={u}>
                    <button type="button" className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold hover:border-accent" onClick={() => setSaving(u)}>
                      <Plus className="size-3" aria-hidden="true" />
                      {u}
                    </button>
                  </li>
                ))}
              </ul>
              {saving !== null && (
                <MyFoodForm
                  key={saving}
                  name={saving.replace(/^[\d./\s]+(g|ml|pc|pcs)?\s*/i, "")}
                  onCancel={() => setSaving(null)}
                  onSaved={() => {
                    setSaving(null);
                    foods.reload();
                  }}
                />
              )}
            </div>
          )}
          {has && (
            <Button
              variant="primary"
              className="mt-3"
              onClick={() => {
                onAdd(meal);
                setText("");
              }}
            >
              <Sparkles className="size-4" aria-hidden="true" />
              Add {meal.lines.length} food{meal.lines.length === 1 ? "" : "s"} to meal
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
