"use client";

import { useState } from "react";
import type { Stored } from "@/domain/entities";
import { displayLength, displayWeight, unitLabels } from "@/domain/units";
import { addDays } from "@/domain/time";
import { dailyWeights } from "@/domain/weight";
import { api } from "../api-client";
import { authClient } from "../auth/auth-client";
import type { AppError } from "@/domain/result";
import { Button, Card, Field, FormMessages, inputClass } from "../components/form";
import { ErrorState, PageHeader } from "../components/states";
import { fmt, formatDay } from "../forms";
import { deviceTimeZone, useProfile } from "../use-profile";
import { useRequest } from "../use-request";
import { ACTIVITY_LABELS, newProfileDraft, profileToDraft } from "./profile-draft";
import { ProfileForm } from "./ProfileForm";
import { TargetsCard } from "./TargetsCard";

const loadTargets = () => api.targets.list();
/** The last 30 days is enough to find a recent weigh-in for the estimate. */
const loadRecentWeights = (today: string) => api.weights.list({ from: addDays(today, -30), to: today });

function SignOut() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await authClient().signOut();
        window.location.assign("/signin");
      }}
    >
      Sign out
    </Button>
  );
}

/** Deleting needs the password and removes every log with the account; nothing is kept to restore. */
function DeleteAccountForm({ onCancel }: { onCancel: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await authClient().deleteAccount(password);
    if (r.ok) return window.location.assign("/signin");
    setBusy(false);
    setError(r.error);
  }
  return (
    <form onSubmit={submit} className="w-full space-y-3 rounded-2xl border border-danger/40 bg-danger/5 p-4">
      <p className="text-sm">This permanently deletes your account and every meal, workout, weigh-in, habit and target in it. It can't be undone.</p>
      <Field id="delete-password" label="Password">
        {(p) => <input {...p} type="password" autoComplete="current-password" required className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />}
      </Field>
      <FormMessages error={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="danger" disabled={busy || !password}>
          {busy ? "Deleting…" : "Delete everything"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Keep my account
        </Button>
      </div>
    </form>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  return open ? (
    <DeleteAccountForm onCancel={() => setOpen(false)} />
  ) : (
    <Button variant="danger" onClick={() => setOpen(true)}>
      Delete account
    </Button>
  );
}

function ProfileSummary({ p, onEdit }: { p: Stored<"profile">; onEdit: () => void }) {
  const rate = displayWeight(Math.abs(p.goalRateKgPerWeek), p.unitSystem);
  const rows = [
    ["Born", formatDay(p.birthDate)],
    ["Height", `${fmt(displayLength(p.heightCm, p.unitSystem))} ${unitLabels(p.unitSystem).length}`],
    ["Activity", ACTIVITY_LABELS[p.activityLevel].split(" (")[0]!],
    ["Goal", p.goal === "maintain" ? "Maintain" : `${p.goal === "lose" ? "Lose" : "Gain"} ${fmt(rate.value, 2)} ${rate.unit}/week`],
  ];
  return (
    <Card title={p.displayName} actions={<Button onClick={onEdit}>Edit profile</Button>}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 @lg:grid-cols-4">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="eyebrow">{k}</dt>
            <dd className="mt-1 font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Content() {
  const profile = useProfile();
  const { today } = profile;
  const targets = useRequest("targets", loadTargets);
  const weights = useRequest(today, loadRecentWeights);
  const [editing, setEditing] = useState(false);

  const failed = [profile, targets, weights].find((r) => r.state.status === "error");
  if (failed?.state.status === "error") {
    return (
      <Card>
        <ErrorState error={failed.state.error} onRetry={failed.reload} />
      </Card>
    );
  }
  if (!today || profile.state.status !== "success" || targets.state.status !== "success" || weights.state.status !== "success") {
    return <div className="h-48 skeleton rounded-3xl" aria-busy="true" aria-label="Loading profile" />;
  }

  const p = profile.state.data;
  if (!p || editing) {
    return (
      <ProfileForm
        draft={p ? profileToDraft(p) : newProfileDraft(deviceTimeZone())}
        version={p?.version}
        onCancel={p ? () => setEditing(false) : undefined}
        onSaved={() => {
          setEditing(false);
          profile.reload();
        }}
      />
    );
  }
  const latest = [...dailyWeights(weights.state.data)].at(-1);
  return (
    <>
      <ProfileSummary p={p} onEdit={() => setEditing(true)} />
      <TargetsCard profile={p} targets={targets.state.data} latestWeight={latest ? { localDate: latest[0], kg: latest[1] } : null} today={today} onSaved={targets.reload} />
    </>
  );
}

/** Profile, energy estimate and targets, and account. */
export function ProfileView() {
  return (
    <>
      <PageHeader title="Profile and targets" />
      <div className="space-y-4">
        <Content />
        <Card title="Account">
          <div className="flex flex-wrap items-start gap-2">
            <SignOut />
            <DeleteAccount />
          </div>
        </Card>
      </div>
    </>
  );
}
