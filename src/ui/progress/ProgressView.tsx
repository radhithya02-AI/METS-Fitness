"use client";

import { ErrorState, PageHeader, PageLoading } from "../components/states";
import { useProfile } from "../use-profile";
import { HabitsSection } from "./HabitsSection";
import { WeightSection } from "./WeightSection";

/** Weight trend and habit check-ins. */
export function ProgressView() {
  const profile = useProfile();
  const { today, units } = profile;
  if (profile.state.status === "loading" || !today) return <PageLoading title="Progress" />;
  return (
    <>
      <PageHeader title="Progress" />
      {profile.state.status === "error" ? (
        <ErrorState error={profile.state.error} onRetry={profile.reload} />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[3fr_2fr] xl:items-start">
          <WeightSection today={today} units={units} />
          <HabitsSection today={today} />
        </div>
      )}
    </>
  );
}
