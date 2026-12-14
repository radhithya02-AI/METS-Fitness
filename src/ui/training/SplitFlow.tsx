"use client";

import { ArrowRight, Check, ChevronDown, Hammer, Plus, Sparkles, Trophy, X } from "lucide-react";
import { useState } from "react";
import type { Stored } from "@/domain/entities";
import { newId } from "@/domain/ids";
import type { UserProfile } from "@/domain/profile";
import { buildPlan, customRotation, customSplitSchema, scheduledDays, type TrainingPlan } from "@/domain/training/plan";
import { rankSplits, whyTop, type RankedSplit } from "@/domain/training/rank";
import { EQUIPMENT, EXPERIENCE, MUSCLES, TRAINING_FOCUS, weekSchedule, type Muscle, type Split, type TrainingPrefs } from "@/domain/training/splits";
import { Button, Card, Field, FormMessages, inputClass } from "../components/form";
import { Meter, stagger } from "../components/metric";
import { useSave } from "../use-save";
import { KineticTransition } from "./KineticTransition";
import { PlanEditor } from "./PlanEditor";
import { repsLabel } from "./plan-session";

type Chosen = Pick<Split, "id" | "name" | "days" | "rotation">;
type Stage = { kind: "choose" } | { kind: "custom" } | { kind: "warp"; split: Chosen } | { kind: "path"; split: Chosen } | { kind: "manual"; plan: TrainingPlan };

const LABELS = {
  experience: { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" },
  equipment: { full_gym: "Full gym", dumbbells: "Dumbbells", bodyweight: "Bodyweight" },
  focus: { muscle: "Build muscle", strength: "Get stronger", fat_loss: "Lose fat", general: "General fitness" },
} as const;
const MINUTES = [30, 45, 60, 75, 90] as const;
const WEEK = "MTWTFSS";

function Segmented<T extends string | number>({ label, value, options, onChange, format = String }: { label: string; value: T; options: readonly T[]; onChange: (v: T) => void; format?: (v: T) => string }) {
  return (
    <fieldset>
      <legend className="eyebrow mb-2">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={o === value}
            className={`min-h-10 rounded-full border px-3.5 text-sm font-semibold transition-[background-color,border-color,transform] duration-200 active:scale-95 ${o === value ? "border-accent bg-accent text-on-accent" : "border-line hover:border-muted/50"}`}
            onClick={() => onChange(o)}
          >
            {format(o)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function WeekPreview({ schedule }: { schedule: readonly (string | null)[] }) {
  return (
    <ol className="flex gap-1" aria-label="Week preview">
      {schedule.map((k, i) => (
        <li key={i} title={k ?? "Rest"} className={`grid h-7 w-6 place-items-center rounded-md font-mono text-[0.625rem] ${k ? "bg-accent-soft font-semibold text-accent" : "bg-surface-2 text-muted"}`}>
          {WEEK[i]}
        </li>
      ))}
    </ol>
  );
}

function SplitCard({ r, rank, prefs, onChoose }: { r: RankedSplit; rank: number; prefs: TrainingPrefs; onChoose: () => void }) {
  const [open, setOpen] = useState(false);
  const best = rank === 0;
  const schedule = weekSchedule(r.split.rotation, scheduledDays(r.split, prefs));
  return (
    <li className={`card lift rise p-5 ${best ? "ring-1 ring-accent" : ""}`} style={stagger(rank)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow flex items-center gap-1.5">
            {best ? <Trophy className="size-3 text-accent" aria-hidden="true" /> : null}
            {best ? "Best fit" : `#${rank + 1}`} · {r.split.short}
          </p>
          <h3 className="mt-1 font-display text-2xl leading-tight">{r.split.name}</h3>
        </div>
        <p className="shrink-0 text-right">
          <span className={`font-numeric text-3xl leading-none ${best ? "text-accent" : ""}`}>{r.score}</span>
          <span className="unit block text-2xs">fit score</span>
        </p>
      </div>
      <Meter className="mt-3 h-1.5" share={r.score / 100} color={best ? "var(--color-accent)" : "var(--color-trend)"} index={rank} label={{ name: `${r.split.name} fit`, value: r.score, max: 100 }} />
      <ul className="mt-3 space-y-1 text-sm">
        {r.reasons.slice(0, 2).map((t) => (
          <li key={t} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            {t}
          </li>
        ))}
        {r.cautions.slice(0, 1).map((t) => (
          <li key={t} className="flex gap-2 text-muted">
            <X className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
            {t}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <WeekPreview schedule={schedule} />
        <div className="flex gap-2">
          <Button variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
            Why
            <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </Button>
          <Button variant={best ? "primary" : "secondary"} onClick={onChoose}>
            Choose
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
      {open && (
        <div className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
          <p>{r.split.rationale}</p>
          <p className="text-muted">{r.split.structure}</p>
          <p className="eyebrow">Each muscle {r.split.frequency}× a week · about {r.split.typicalMinutes} min a session</p>
          {r.reasons.slice(2).concat(r.cautions.slice(1)).map((t) => (
            <p key={t} className="text-muted">
              {t}
            </p>
          ))}
        </div>
      )}
    </li>
  );
}

type CustomDay = { name: string; muscles: Muscle[] };

function CustomSplitBuilder({ onUse, onCancel }: { onUse: (s: Chosen) => void; onCancel: () => void }) {
  const [name, setName] = useState("My split");
  const [days, setDays] = useState<CustomDay[]>([
    { name: "Day 1", muscles: ["chest", "back", "shoulders"] },
    { name: "Day 2", muscles: ["quads", "hamstrings", "glutes", "calves"] },
  ]);
  const [errors, setErrors] = useState<string[]>([]);
  const toggle = (i: number, m: Muscle) => setDays(days.map((d, j) => (j === i ? { ...d, muscles: d.muscles.includes(m) ? d.muscles.filter((x) => x !== m) : [...d.muscles, m] } : d)));
  function use() {
    const r = customSplitSchema.safeParse({ name, days });
    if (!r.success) {
      setErrors([...new Set(r.error.issues.map((i) => (i.path.includes("muscles") ? `Day ${Number(i.path[1]) + 1} needs at least one muscle.` : i.path.includes("name") ? "Every day and the split need a name." : i.message)))]);
      return;
    }
    onUse({ id: "custom", name: r.data.name, days: r.data.days.length, rotation: customRotation(r.data) });
  }
  return (
    <Card title="Build your own split" className="border-accent">
      <div className="space-y-4">
        <Field id="cs-name" label="Split name">
          {(p) => <input {...p} className={inputClass} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <ol className="space-y-3">
          {days.map((d, i) => (
            <li key={i} className="rounded-2xl bg-surface-2 p-4">
              <div className="flex items-end gap-2">
                <Field id={`cs-day-${i}`} label={`Day ${i + 1}`} className="flex-1">
                  {(p) => <input {...p} className={inputClass} value={d.name} maxLength={40} onChange={(e) => setDays(days.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />}
                </Field>
                {days.length > 1 && (
                  <button type="button" aria-label={`Remove day ${i + 1}`} className="grid size-12 place-items-center rounded-2xl text-muted hover:bg-surface hover:text-danger" onClick={() => setDays(days.filter((_, j) => j !== i))}>
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={`Muscles on day ${i + 1}`}>
                {MUSCLES.map((m) => (
                  <button key={m} type="button" aria-pressed={d.muscles.includes(m)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${d.muscles.includes(m) ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-ink"}`} onClick={() => toggle(i, m)}>
                    {m}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ol>
        <Button onClick={() => setDays([...days, { name: `Day ${days.length + 1}`, muscles: [] }])} disabled={days.length >= 7}>
          <Plus className="size-4" aria-hidden="true" />
          Add day
        </Button>
        {errors.map((e) => (
          <p key={e} className="text-sm text-danger" role="alert">
            {e}
          </p>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={use}>
            Use this split
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Back to ranking
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** After the warp: coach plan or build it by hand on the chosen split's days. */
function PathChoice({ split, prefs, busy, error, onCoach, onManual, onBack }: { split: Chosen; prefs: TrainingPrefs; busy: boolean; error: ReturnType<typeof useSave>["error"]; onCoach: () => void; onManual: () => void; onBack: () => void }) {
  const preview = buildPlan({ id: newId(), split, prefs, mode: "coach", today: "2000-01-03" });
  return (
    <section className="rise space-y-4" aria-labelledby="path-title">
      <div>
        <p className="eyebrow text-accent">You chose {split.name}</p>
        <h2 id="path-title" className="mt-1 font-display text-3xl sm:text-4xl">
          How do you want to train it?
        </h2>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="card lift flex flex-col p-5" style={stagger(0)}>
          <Sparkles className="size-6 text-accent" aria-hidden="true" />
          <h3 className="mt-3 text-xl font-bold">Coach default plan</h3>
          <p className="mt-1 text-sm text-muted">Day-by-day workouts picked for your goal, experience and {LABELS.equipment[prefs.equipment].toLowerCase()}, with rest days set. You can edit it any time.</p>
          <ul className="mt-4 flex-1 space-y-2 text-sm">
            {preview.days.slice(0, 3).map((d) => (
              <li key={d.key}>
                <span className="font-semibold">{d.name}</span>
                <span className="text-muted"> · {d.exercises.slice(0, 3).map((e) => `${e.name} ${e.sets}×${repsLabel(e)}`).join(", ")}{d.exercises.length > 3 ? "…" : ""}</span>
              </li>
            ))}
          </ul>
          <Button variant="primary" className="mt-5" disabled={busy} onClick={onCoach}>
            {busy ? "Building…" : "Use the coach plan"}
          </Button>
        </div>
        <div className="card lift flex flex-col p-5" style={stagger(1)}>
          <Hammer className="size-6 text-trend" aria-hidden="true" />
          <h3 className="mt-3 text-xl font-bold">Manual plan on {split.name}</h3>
          <p className="mt-1 text-sm text-muted">Keep the split&apos;s {preview.days.length} days and weekly rhythm, and choose every exercise, set and rep range yourself. Suggestions are one tap away.</p>
          <ul className="mt-4 flex-1 space-y-2 text-sm">
            {preview.days.map((d) => (
              <li key={d.key}>
                <span className="font-semibold">{d.name}</span>
                <span className="text-muted capitalize"> · {d.muscles.join(", ")}</span>
              </li>
            ))}
          </ul>
          <Button className="mt-5" disabled={busy} onClick={onManual}>
            Build it myself
          </Button>
        </div>
      </div>
      <FormMessages error={error} />
      <Button variant="ghost" onClick={onBack}>
        Pick a different split
      </Button>
    </section>
  );
}

type Props = { goal: UserProfile["goal"] | undefined; current: Stored<"plans"> | null; initialPrefs: TrainingPrefs; today: string; onSaved: (p: Stored<"plans">) => void; onCancel: () => void };

/**
 * Choosing a split: set days, experience, setup and focus; see the seven splits ranked for you with the
 * reasons; or build your own. Choosing plays the warp, then offers the coach plan or a manual plan.
 */
export function SplitFlow({ goal, current, initialPrefs, today, onSaved, onCancel }: Props) {
  const [prefs, setPrefs] = useState(initialPrefs);
  const [stage, setStage] = useState<Stage>({ kind: "choose" });
  const { save, saving, error } = useSave("plans");
  const ranked = rankSplits(prefs, goal);
  const set = <K extends keyof TrainingPrefs>(k: K) => (v: TrainingPrefs[K]) => setPrefs({ ...prefs, [k]: v });
  // Re-choosing a split replaces the plan in place, so there is only ever one plan and adherence starts over.
  const plan = (split: Chosen, mode: TrainingPlan["mode"]) => buildPlan({ id: current?.id ?? newId(), split, prefs, mode, today });

  async function coach(split: Chosen) {
    const r = await save(plan(split, "coach"), current?.version);
    if (r.ok) onSaved(r.value.data);
  }

  if (stage.kind === "manual") {
    return <PlanEditor title={`Build your ${stage.plan.splitName} plan`} plan={stage.plan} version={current?.version} onSaved={onSaved} onCancel={() => setStage({ kind: "choose" })} />;
  }
  if (stage.kind === "path" || stage.kind === "warp") {
    return (
      <>
        {stage.kind === "warp" && <KineticTransition title={stage.split.name} schedule={weekSchedule(stage.split.rotation, scheduledDays(stage.split, prefs))} onDone={() => setStage({ kind: "path", split: stage.split })} />}
        <PathChoice split={stage.split} prefs={prefs} busy={saving} error={error} onCoach={() => coach(stage.split)} onManual={() => setStage({ kind: "manual", plan: plan(stage.split, "manual") })} onBack={() => setStage({ kind: "choose" })} />
      </>
    );
  }
  if (stage.kind === "custom") return <CustomSplitBuilder onCancel={() => setStage({ kind: "choose" })} onUse={(split) => setStage({ kind: "warp", split })} />;

  return (
    <section className="space-y-5" aria-labelledby="split-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Training split</p>
          <h2 id="split-title" className="mt-1 font-display text-3xl sm:text-4xl">
            Find your split
          </h2>
        </div>
        {current && (
          <Button variant="ghost" onClick={onCancel}>
            Keep {current.splitName}
          </Button>
        )}
      </div>
      <Card>
        <div className="grid gap-5 @2xl:grid-cols-2">
          <Segmented label="Days a week" value={prefs.daysPerWeek} options={[2, 3, 4, 5, 6, 7]} onChange={set("daysPerWeek")} />
          <Segmented label="Experience" value={prefs.experience} options={EXPERIENCE} onChange={set("experience")} format={(v) => LABELS.experience[v]} />
          <Segmented label="Setup" value={prefs.equipment} options={EQUIPMENT} onChange={set("equipment")} format={(v) => LABELS.equipment[v]} />
          <Segmented label="Focus" value={prefs.focus} options={TRAINING_FOCUS} onChange={set("focus")} format={(v) => LABELS.focus[v]} />
          <Segmented label="Session length" value={prefs.sessionMinutes as (typeof MINUTES)[number]} options={MINUTES} onChange={set("sessionMinutes")} format={(v) => `${v} min`} />
        </div>
      </Card>
      <p className="rounded-2xl border border-accent/40 bg-accent-soft/50 px-4 py-3 text-sm" aria-live="polite">
        {whyTop(ranked, prefs)}
      </p>
      <ol className="grid gap-3 lg:grid-cols-2">
        {ranked.map((r, i) => (
          <SplitCard key={r.split.id} r={r} rank={i} prefs={prefs} onChoose={() => setStage({ kind: "warp", split: r.split })} />
        ))}
        <li className="rise" style={stagger(ranked.length)}>
          <button type="button" className="flex size-full min-h-40 flex-col items-start justify-center gap-2 rounded-3xl border border-dashed border-line p-5 text-left transition-colors hover:border-accent" onClick={() => setStage({ kind: "custom" })}>
            <Plus className="size-6 text-accent" aria-hidden="true" />
            <span className="text-xl font-bold">Create your own split</span>
            <span className="text-sm text-muted">Name your days and pick the muscles each one trains. The coach can still fill in the exercises.</span>
          </button>
        </li>
      </ol>
    </section>
  );
}
