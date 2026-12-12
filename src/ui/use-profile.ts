"use client";

import type { Stored } from "@/domain/entities";
import { ok, type Result } from "@/domain/result";
import { api } from "./api-client";
import { useRequest } from "./use-request";

/** The user's profile, or null before it's set up. */
async function loadProfile(): Promise<Result<Stored<"profile"> | null>> {
  const r = await api.profile.list();
  return r.ok ? ok(r.value[0] ?? null) : r;
}

export const useProfile = () => useRequest("profile", loadProfile);
