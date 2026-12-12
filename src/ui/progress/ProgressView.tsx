"use client";

import { ErrorState, PageHeader } from "../components/states";
import { useProfile } from "../use-profile";
import { HabitsSection } from "./HabitsSection";
import { WeightSection } from "./WeightSection";

/** Weight trend and habit check-ins. */
export function ProgressView() {
  const profile = useProfile();
  const { today, units } = profile;
  return (
    <>
      <PageHeader title="Progress" />
      {profile.state.status === "error" ? (
        <ErrorState error={profile.state.error} onRetry={profile.reload} />
      ) : today && profile.state.status === "success" && (
        <div className="grid gap-4 xl:grid-cols-[3fr_2fr] xl:items-start">
          <WeightSection today={today} units={units} />
          <HabitsSection today={today} />
        </div>
      )}
    </>
  );
}
