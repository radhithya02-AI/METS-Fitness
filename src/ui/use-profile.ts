"use client";

import { useEffect, useState } from "react";
import type { Stored } from "@/domain/entities";
import { ok, type Result } from "@/domain/result";
import { toLocalDate } from "@/domain/time";
import type { UnitSystem } from "@/domain/units";
import { api } from "./api-client";
import { useRequest } from "./use-request";

export const deviceTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The user's profile, or null before it's set up. */
async function loadProfile(): Promise<Result<Stored<"profile"> | null>> {
  const r = await api.profile.list();
  return r.ok ? ok(r.value[0] ?? null) : r;
}

/**
 * The profile request plus what every screen derives from it:
 * - `units`: metric until the profile says otherwise.
 * - `today`: `YYYY-MM-DD` in the profile's timezone (the device's before a profile exists), the same
 *   day the server's back-dating check uses. Null until the profile request settles.
 */
export function useProfile() {
  const request = useRequest("profile", loadProfile);
  const [now, setNow] = useState<Date | null>(null);
  const profile = request.state.status === "success" ? request.state.data : null;
  const timeZone = profile?.timezone ?? deviceTimeZone();
  // Re-read the clock each minute and when the tab comes back, so a page left open overnight moves on
  // to the new day. The Date only changes when the day does, so screens don't re-render every minute.
  useEffect(() => {
    const tick = () => {
      const next = new Date();
      setNow((prev) => (prev && toLocalDate(prev, timeZone) === toLocalDate(next, timeZone) ? prev : next));
    };
    tick();
    const timer = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [timeZone]);
  const units: UnitSystem = profile?.unitSystem ?? "metric";
  const today = now && request.state.status !== "loading" ? toLocalDate(now, timeZone) : null;
  return { ...request, units, today };
}
