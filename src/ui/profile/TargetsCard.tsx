"use client";

import { useState } from "react";
import { energyEstimate, suggestTargets, targetPlan } from "@/domain/energy";
import type { Stored } from "@/domain/entities";
import { targetFor, type NutritionTarget } from "@/domain/profile";
import type { Warning } from "@/domain/result";
import { displayWeight, unitLabels, weightToKg } from "@/domain/units";
import { Button, Card, Field, FormMessages, inputClass } from "../components/form";
import { fmt, formatDay, macroKcalOf, num } from "../forms";
import { useSave } from "../use-save";
import { draftToTarget, EMPTY_TARGET, targetToDraft, type TargetDraft } from "./profile-draft";

type Props = {
  profile: Stored<"profile">;
  targets: Stored<"targets">[];
  /** Latest logged weight, used for the estimate. Null asks the user for one. */
  latestWeight: { kg: number; localDate: string } | null;
  today: string;
  onSaved: () => void;
};

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className={`text-right tabular-nums ${strong ? "font-bold text-accent" : ""}`}>{value}</dd>
    </div>
  );
}

const MACRO_FIELDS = [
  ["kcal", "Calories"],
  ["proteinG", "Protein g"],
  ["carbsG", "Carbs g"],
  ["fatG", "Fat g"],
] as const;

/** BMR, TDEE and suggested targets from the profile and weight, plus manual targets. All maths is in domain/. */
export function TargetsCard({ profile, targets, latestWeight, today, onSaved }: Props) {
  const units = profile.unitSystem;
  const [typedWeight, setTypedWeight] = useState("");
  const typed = num(typedWeight);
  const weightKg = latestWeight?.kg ?? (typed === undefined ? undefined : weightToKg(typed, units));
  const current = targetFor(today, targets);
  const sameDay = targets.find((t) => t.effectiveFrom === today);
  const [manual, setManual] = useState<TargetDraft | null>(null);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const { save, saving, error, fieldError } = useSave("targets");

  const estimate = weightKg !== undefined && weightKg >= 25 ? energyEstimate(profile, weightKg, today) : null;
  const plan = estimate && targetPlan(profile, weightKg!, today);
  const suggested = estimate && suggestTargets(profile, weightKg!, today);

  async function apply(draft: TargetDraft, mode: NutritionTarget["mode"]) {
    const r = await save(draftToTarget(draft, mode, today, sameDay), sameDay?.version);
    if (!r.ok) return;
    setManual(null);
    setWarnings(r.value.warnings);
    onSaved();
  }

  const manualKcal = manual ? macroKcalOf(manual) : undefined;

  return (
    <Card title="Energy and targets">
      <div className="grid gap-6 @2xl:grid-cols-2">
        <div>
          <h3 className="eyebrow mb-2">Estimate</h3>
          {latestWeight ? (
            <p className="mb-2 text-xs text-muted">
              Using your weigh-in of {fmt(displayWeight(latestWeight.kg, units).value)} {displayWeight(latestWeight.kg, units).unit} on {formatDay(latestWeight.localDate, today)}.
            </p>
          ) : (
            <Field id="t-weight" label={`Current weight (${unitLabels(units).weight})`} hint="Log weigh-ins under Progress to keep this current.">
              {(p) => <input {...p} inputMode="decimal" className={inputClass} value={typedWeight} onChange={(e) => setTypedWeight(e.target.value)} />}
            </Field>
          )}
          {estimate && suggested ? (
            <dl className="mt-2 divide-y divide-line">
              <Row label={`Resting energy (BMR, age ${estimate.age})`} value={`${fmt(estimate.bmrKcal, 0)} kcal`} />
              <Row label="Daily energy use (TDEE)" value={`${fmt(estimate.tdeeKcal, 0)} kcal`} />
              <Row label="Suggested calories" value={`${fmt(suggested.kcal, 0)} kcal`} strong />
              <Row label="Protein · carbs · fat" value={`${suggested.proteinG} · ${suggested.carbsG} · ${suggested.fatG} g`} />
              {plan && (
                <>
                  <Row label="Daily change from TDEE" value={`${plan.appliedDeltaKcal > 0 ? "+" : ""}${fmt(plan.appliedDeltaKcal, 0)} kcal`} />
                  <Row label="Expected pace" value={`${plan.expectedKgPerWeek > 0 ? "+" : ""}${fmt(displayWeight(Math.abs(plan.expectedKgPerWeek), units).value * Math.sign(plan.expectedKgPerWeek), 2)} ${unitLabels(units).weight}/week`} />
                  <Row label="Protein · fat per kg" value={`${fmt(plan.proteinPerKg)} · ${fmt(plan.fatPerKg)} g/kg`} />
                </>
              )}
            </dl>
          ) : (
            <p className="mt-2 text-sm text-muted">Add your weight to see the estimate.</p>
          )}
          {plan && plan.notes.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-xs text-muted" aria-label="How the suggestion was adjusted">
              {plan.notes.map((n) => (
                <li key={n.code} className="rounded-xl border border-line px-3 py-2">{n.message}</li>
              ))}
            </ul>
          )}
          {suggested && (
            <Button variant="primary" className="mt-3" disabled={saving} onClick={() => apply(targetToDraft(suggested), "computed")}>
              Use suggested targets
            </Button>
          )}
        </div>

        <div>
          <h3 className="eyebrow mb-2">Your targets</h3>
          {current ? (
            <dl className="divide-y divide-line">
              <Row label="Calories" value={`${fmt(current.kcal, 0)} kcal`} strong />
              <Row label="Protein" value={`${current.proteinG} g`} />
              <Row label="Carbs" value={`${current.carbsG} g`} />
              <Row label="Fat" value={`${current.fatG} g`} />
              <Row label="Since" value={`${formatDay(current.effectiveFrom, today)} · ${current.mode === "computed" ? "suggested" : "set by you"}`} />
            </dl>
          ) : (
            <p className="text-sm text-muted">No targets yet. Use the suggestion or set your own.</p>
          )}
          {manual ? (
            <form className="mt-3 space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); void apply(manual, "manual"); }}>
              <div className="grid grid-cols-2 gap-3">
                {MACRO_FIELDS.map(([k, label]) => (
                  <Field key={k} id={`t-${k}`} label={label} error={fieldError(k)}>
                    {(p) => <input {...p} aria-invalid={p.invalid} inputMode="numeric" className={inputClass} value={manual[k]} onChange={(e) => setManual({ ...manual, [k]: e.target.value })} />}
                  </Field>
                ))}
              </div>
              {manualKcal !== undefined && <p className="text-xs text-muted">Macros add up to {fmt(manualKcal, 0)} kcal. They must be within 5% of calories.</p>}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="primary" disabled={saving}>
                  Save targets
                </Button>
                <Button variant="ghost" onClick={() => setManual(null)}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <Button className="mt-3" onClick={() => { const base = current ?? suggested; setManual(base ? targetToDraft(base) : EMPTY_TARGET); }}>
              Set my own
            </Button>
          )}
          <div className="mt-3">
            <FormMessages error={error} warnings={warnings} />
          </div>
        </div>
      </div>
    </Card>
  );
}
