"use client";

import { useState } from "react";
import type { Stored } from "@/domain/entities";
import type { Warning } from "@/domain/result";
import { FOOD_UNITS } from "@/domain/meal";
import { earliestLogDate } from "@/domain/time";
import { Button, Card, Field, FormMessages, inputClass, FormActions } from "../components/form";
import { useSave } from "../use-save";
import { macroKcalOf } from "../forms";
import { assist } from "../api-client";
import { AssistBox } from "../components/AssistBox";
import { isOn, useAssistStatus } from "../use-assist-status";
import { draftToMeal, emptyItem, withAssistItems, withCalculatedItems, editItem, MEAL_TYPES, type ItemDraft, type MealDraft } from "./meal-draft";
import { MealCalculator } from "./MealCalculator";

const isOfflineRef = (ref?: string) => Boolean(ref && /^(food|dish|custom):/.test(ref));

type Props = {
  draft: MealDraft;
  /** Present when editing: the stored version guards against overwriting a newer edit. */
  version?: number;
  today: string;
  onSaved: (meal: Stored<"meals">, warnings: Warning[]) => void;
  onCancel: () => void;
};

const MACROS = [
  ["proteinG", "Protein g"],
  ["carbsG", "Carbs g"],
  ["fatG", "Fat g"],
] as const;

export function MealForm({ draft: initial, version, today, onSaved, onCancel }: Props) {
  const [d, setD] = useState(initial);
  const { save, saving, error, fieldError } = useSave("meals");
  const ai = useAssistStatus();
  const setItem = (i: number, patch: Partial<ItemDraft>) => setD({ ...d, items: d.items.map((it, j) => (j === i ? editItem(it, patch) : it)) });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await save(draftToMeal(d), version);
    if (r.ok) onSaved(r.value.data, r.value.warnings);
  }

  const id = (name: string) => `meal-${d.id}-${name}`;

  return (
    <Card title={version === undefined ? "Add meal" : "Edit meal"} className="border-accent">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field id={id("type")} label="Meal" error={fieldError("mealType")}>
            {(p) => (
              <select {...p} className={inputClass} value={d.mealType} onChange={(e) => setD({ ...d, mealType: e.target.value as MealDraft["mealType"] })}>
                {MEAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t[0]!.toUpperCase() + t.slice(1)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id={id("date")} label="Date" error={fieldError("localDate")} hint="Up to 365 days back">
            {(p) => (
              <input {...p} aria-invalid={p.invalid} type="date" className={inputClass} value={d.localDate} min={earliestLogDate(today)} max={today} onChange={(e) => setD({ ...d, localDate: e.target.value })} />
            )}
          </Field>
          <Field id={id("time")} label="Time" error={fieldError("occurredAt")}>
            {(p) => <input {...p} type="time" className={inputClass} value={d.time} onChange={(e) => setD({ ...d, time: e.target.value })} />}
          </Field>
        </div>

        <MealCalculator id={id("calc")} onAdd={(m) => setD((prev) => withCalculatedItems(prev, m))} />

        {isOn(ai, "food") && (
          <AssistBox
            id={id("assist")}
            label="Describe what you ate"
            placeholder="e.g. 2 fried eggs, a slice of toast and a banana"
            run={assist.food}
            onResult={(r) => setD((prev) => withAssistItems(prev, r.items))}
            note={(r) => {
              const missing = r.items.filter((i) => !i.nutrients).map((i) => i.name);
              if (missing.length) return `No nutrient data found for ${missing.join(", ")}. Enter those nutrients yourself.`;
              return r.needsConfirmation ? "Some amounts are rough estimates. Check the weights before saving." : "Nutrients come from USDA FoodData Central. Check the amounts before saving.";
            }}
          />
        )}

        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-medium">Foods</legend>
          {fieldError("items")?.map((m) => (
            <p key={m} className="text-xs text-danger">
              {m}
            </p>
          ))}
          {d.items.map((item, i) => {
            const err = (f: string) => fieldError(`items.${i}.${f}`);
            const implied = macroKcalOf(item);
            return (
              <div key={i} className="rounded-2xl bg-surface-2 p-4">
                <div className="grid grid-cols-2 gap-3 @lg:grid-cols-[2fr_1fr_1fr_1fr]">
                  <Field id={id(`${i}-name`)} label="Food" error={err("name")} className="col-span-2 @lg:col-span-1">
                    {(p) => <input {...p} aria-invalid={p.invalid} className={inputClass} value={item.name} placeholder="e.g. Oats" onChange={(e) => setItem(i, { name: e.target.value })} />}
                  </Field>
                  <Field id={id(`${i}-qty`)} label="Amount" error={err("quantity")}>
                    {(p) => <input {...p} aria-invalid={p.invalid} inputMode="decimal" className={inputClass} value={item.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} />}
                  </Field>
                  <Field id={id(`${i}-unit`)} label="Unit">
                    {(p) => (
                      <select {...p} className={inputClass} value={item.unit} onChange={(e) => setItem(i, { unit: e.target.value as ItemDraft["unit"] })}>
                        {FOOD_UNITS.map((u) => (
                          <option key={u}>{u}</option>
                        ))}
                      </select>
                    )}
                  </Field>
                  <Field id={id(`${i}-grams`)} label="Weight g" error={err("grams")} hint={item.unit === "g" || item.unit === "ml" ? "Defaults to amount" : undefined} className="col-span-2 @lg:col-span-1">
                    {(p) => <input {...p} aria-invalid={p.invalid} inputMode="decimal" className={inputClass} value={item.grams} onChange={(e) => setItem(i, { grams: e.target.value })} />}
                  </Field>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 @lg:grid-cols-4">
                  {MACROS.map(([key, label]) => (
                    <Field key={key} id={id(`${i}-${key}`)} label={label} error={err(key)}>
                      {(p) => <input {...p} aria-invalid={p.invalid} inputMode="decimal" className={inputClass} value={item[key]} onChange={(e) => setItem(i, { [key]: e.target.value })} />}
                    </Field>
                  ))}
                  <Field id={id(`${i}-kcal`)} label="kcal" error={err("kcal")} hint={implied !== undefined && item.kcal === "" ? `${implied} from macros` : undefined}>
                    {(p) => <input {...p} aria-invalid={p.invalid} inputMode="numeric" className={inputClass} value={item.kcal} placeholder={implied === undefined ? "" : String(implied)} onChange={(e) => setItem(i, { kcal: e.target.value })} />}
                  </Field>
                </div>
                {item.matchedName && (
                  <p className="mt-2 text-xs text-muted">
                    {isOfflineRef(item.foodRefId) ? "METS food table" : "USDA match"}: {item.matchedName}. Nutrients follow the amount and weight.
                  </p>
                )}
                {d.items.length > 1 && (
                  <Button variant="ghost" className="mt-2" onClick={() => setD({ ...d, items: d.items.filter((_, j) => j !== i) })}>
                    Remove food
                  </Button>
                )}
              </div>
            );
          })}
          <Button onClick={() => setD({ ...d, items: [...d.items, emptyItem()] })} disabled={d.items.length >= 50}>
            Add another food
          </Button>
        </fieldset>

        <Field id={id("note")} label="Note (optional)" error={fieldError("note")}>
          {(p) => <input {...p} className={inputClass} value={d.note} maxLength={500} onChange={(e) => setD({ ...d, note: e.target.value })} />}
        </Field>

        <FormMessages error={error} />
        <FormActions>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving…" : "Save meal"}
          </Button>
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        </FormActions>
      </form>
    </Card>
  );
}
