"use client";

import { PageHeader } from "../components/states";
import { useProfile } from "../use-profile";
import { useToday } from "../use-today";
import { HabitsSection } from "./HabitsSection";
import { WeightSection } from "./WeightSection";

/** Weight trend and habit check-ins. */
export function ProgressView() {
  const today = useToday();
  const profile = useProfile();
  const units = profile.state.status === "success" && profile.state.data ? profile.state.data.unitSystem : "metric";
  return (
    <>
      <PageHeader title="Progress" />
      {today && profile.state.status !== "loading" && (
        <div className="grid gap-4 xl:grid-cols-[3fr_2fr] xl:items-start">
          <WeightSection today={today} units={units} />
          <HabitsSection today={today} />
        </div>
      )}
    </>
  );
}
