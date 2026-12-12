"use client";

import type { Stored } from "@/domain/entities";
import { ok, type Result } from "@/domain/result";
import type { UnitSystem } from "@/domain/units";
import { api } from "./api-client";
import { useRequest } from "./use-request";

/** The user's profile, or null before it's set up. */
async function loadProfile(): Promise<Result<Stored<"profile"> | null>> {
  const r = await api.profile.list();
  return r.ok ? ok(r.value[0] ?? null) : r;
}

/** The profile request plus the unit system to show, metric until the profile says otherwise. */
export function useProfile() {
  const request = useRequest("profile", loadProfile);
  const units: UnitSystem = request.state.status === "success" && request.state.data ? request.state.data.unitSystem : "metric";
  return { ...request, units };
}
