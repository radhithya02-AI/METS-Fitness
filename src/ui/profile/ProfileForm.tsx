"use client";

import { useEffect, useState } from "react";
import { unitLabels } from "@/domain/units";
import { authClient } from "../auth/auth-client";
import type { Stored } from "@/domain/entities";
import { Button, Card, Field, FormMessages, inputClass } from "../components/form";
import { useSave } from "../use-save";
import { ACTIVITY_LABELS, draftToProfile, switchUnits, type ProfileDraft } from "./profile-draft";

type Props = { draft: ProfileDraft; version?: number; onSaved: (p: Stored<"profile">) => void; onCancel?: () => void };

const TIMEZONES = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];

export function ProfileForm({ draft: initial, version, onSaved, onCancel }: Props) {
  const [d, setD] = useState(initial);
  const { save, saving, error, fieldError } = useSave("profile");
  const labels = unitLabels(d.unitSystem);

  // A new profile starts with the name given at sign-up.
  useEffect(() => {
    if (version !== undefined) return;
    void authClient().accountName().then((name) => name && setD((cur) => (cur.displayName ? cur : { ...cur, displayName: name })));
  }, [version]);
  const set = <K extends keyof ProfileDraft>(k: K, v: ProfileDraft[K]) => setD({ ...d, [k]: v });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await save(draftToProfile(d), version);
    if (r.ok) onSaved(r.value.data);
  }

  return (
    <Card title={version === undefined ? "Set up your profile" : "Edit profile"} className="border-accent">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="p-name" label="Name" error={fieldError("displayName")}>
            {(p) => <input {...p} aria-invalid={p.invalid} className={inputClass} value={d.displayName} onChange={(e) => set("displayName", e.target.value)} />}
          </Field>
          <Field id="p-birth" label="Birth date" error={fieldError("birthDate")}>
            {(p) => <input {...p} aria-invalid={p.invalid} type="date" className={inputClass} value={d.birthDate} onChange={(e) => set("birthDate", e.target.value)} />}
          </Field>
          <Field id="p-sex" label="Sex for the energy formula" error={fieldError("sexForEnergyCalc")} hint="Used only to estimate resting energy (Mifflin-St Jeor).">
            {(p) => (
              <select {...p} aria-invalid={p.invalid} className={inputClass} value={d.sexForEnergyCalc} onChange={(e) => set("sexForEnergyCalc", e.target.value as ProfileDraft["sexForEnergyCalc"])}>
                <option value="">Choose…</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            )}
          </Field>
          <Field id="p-units" label="Units">
            {(p) => (
              <select {...p} className={inputClass} value={d.unitSystem} onChange={(e) => setD(switchUnits(d, e.target.value as ProfileDraft["unitSystem"]))}>
                <option value="metric">Metric (kg, cm)</option>
                <option value="imperial">Imperial (lb, in)</option>
              </select>
            )}
          </Field>
          <Field id="p-height" label={`Height (${labels.length})`} error={fieldError("heightCm")}>
            {(p) => <input {...p} aria-invalid={p.invalid} inputMode="decimal" className={inputClass} value={d.height} onChange={(e) => set("height", e.target.value)} />}
          </Field>
          <Field id="p-tz" label="Time zone" error={fieldError("timezone")} hint="Decides which day a log belongs to.">
            {(p) => (
              <>
                <input {...p} aria-invalid={p.invalid} className={inputClass} list="p-tz-list" value={d.timezone} onChange={(e) => set("timezone", e.target.value)} />
                <datalist id="p-tz-list">
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field id="p-activity" label="Activity level" className="sm:col-span-2">
            {(p) => (
              <select {...p} className={inputClass} value={d.activityLevel} onChange={(e) => set("activityLevel", e.target.value as ProfileDraft["activityLevel"])}>
                {Object.entries(ACTIVITY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="p-goal" label="Goal">
            {(p) => (
              <select {...p} className={inputClass} value={d.goal} onChange={(e) => setD({ ...d, goal: e.target.value as ProfileDraft["goal"], rate: e.target.value === "maintain" ? "0" : d.rate === "0" ? "" : d.rate })}>
                <option value="lose">Lose weight</option>
                <option value="maintain">Maintain</option>
                <option value="gain">Gain weight</option>
              </select>
            )}
          </Field>
          {d.goal !== "maintain" && (
            <Field id="p-rate" label={`Rate (${labels.weight} per week)`} error={fieldError("goalRateKgPerWeek")} hint={d.goal === "lose" ? "Up to 1 kg (2.2 lb) a week." : "Up to 0.5 kg (1.1 lb) a week."}>
              {(p) => <input {...p} aria-invalid={p.invalid} inputMode="decimal" className={inputClass} value={d.rate} onChange={(e) => set("rate", e.target.value)} />}
            </Field>
          )}
        </div>
        <FormMessages error={error} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving…" : "Save profile"}
          </Button>
          {onCancel && (
            <Button variant="ghost" onClick={onCancel} disabled={saving}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}
