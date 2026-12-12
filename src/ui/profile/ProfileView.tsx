"use client";

import { useState } from "react";
import { cmToIn, displayWeight } from "@/domain/units";
import { addDays } from "@/domain/time";
import { dailyWeights } from "@/domain/weight";
import { api } from "../api-client";
import { authClient } from "../auth/auth-client";
import { Button, Card } from "../components/form";
import { ErrorState, PageHeader } from "../components/states";
import { fmt } from "../forms";
import { useProfile } from "../use-profile";
import { useRequest } from "../use-request";
import { deviceTimeZone, useToday } from "../use-today";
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

/** Profile, energy estimate and targets, and account. */
export function ProfileView() {
  const today = useToday();
  const profile = useProfile();
  const targets = useRequest("targets", loadTargets);
  const weights = useRequest(today, loadRecentWeights);
  const [editing, setEditing] = useState(false);

  const failed = [profile, targets, weights].find((r) => r.state.status === "error");
  const loading = !today || [profile, targets, weights].some((r) => r.state.status === "loading");

  return (
    <>
      <PageHeader title="Profile and targets" />
      <div className="space-y-4">
        {failed?.state.status === "error" ? (
          <Card>
            <ErrorState error={failed.state.error} onRetry={failed.reload} />
          </Card>
        ) : loading || profile.state.status !== "success" || targets.state.status !== "success" || weights.state.status !== "success" || !today ? (
          <div className="h-48 animate-pulse rounded-2xl bg-surface-2" aria-busy="true" aria-label="Loading profile" />
        ) : !profile.state.data || editing ? (
          <ProfileForm
            draft={profile.state.data ? profileToDraft(profile.state.data) : newProfileDraft(deviceTimeZone())}
            version={profile.state.data?.version}
            onCancel={profile.state.data ? () => setEditing(false) : undefined}
            onSaved={() => {
              setEditing(false);
              profile.reload();
            }}
          />
        ) : (
          (() => {
            const p = profile.state.data;
            const latest = [...dailyWeights(weights.state.data)].at(-1);
            const height = p.unitSystem === "imperial" ? `${fmt(cmToIn(p.heightCm))} in` : `${fmt(p.heightCm)} cm`;
            const rate = displayWeight(Math.abs(p.goalRateKgPerWeek), p.unitSystem);
            return (
              <>
                <Card title={p.displayName} actions={<Button onClick={() => setEditing(true)}>Edit profile</Button>}>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm @lg:grid-cols-4">
                    {[
                      ["Born", p.birthDate],
                      ["Height", height],
                      ["Activity", ACTIVITY_LABELS[p.activityLevel].split(" (")[0]!],
                      ["Goal", p.goal === "maintain" ? "Maintain" : `${p.goal === "lose" ? "Lose" : "Gain"} ${fmt(rate.value, 2)} ${rate.unit}/week`],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-muted">{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </Card>
                <TargetsCard
                  profile={p}
                  targets={targets.state.data}
                  latestWeight={latest ? { localDate: latest[0], kg: latest[1] } : null}
                  today={today}
                  onSaved={targets.reload}
                />
              </>
            );
          })()
        )}
        <Card title="Account">
          <SignOut />
        </Card>
      </div>
    </>
  );
}
