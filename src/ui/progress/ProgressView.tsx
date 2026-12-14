"use client";

import { ErrorState, PageHeader, PageLoading } from "../components/states";
import { useProfile } from "../use-profile";
import { HabitsSection } from "./HabitsSection";
import { PlanAlignment } from "./PlanAlignment";
import { WeightSection } from "./WeightSection";

/** Plan alignment (split adherence, volume, weight pace, intake vs targets), weight trend and habits. */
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
        <div className="space-y-4">
          <PlanAlignment today={today} units={units} goalRateKgPerWeek={profile.state.data?.goalRateKgPerWeek ?? 0} />
          <div className="grid gap-4 xl:grid-cols-[3fr_2fr] xl:items-start">
            <WeightSection today={today} units={units} />
            <HabitsSection today={today} />
          </div>
        </div>
      )}
    </>
  );
}
