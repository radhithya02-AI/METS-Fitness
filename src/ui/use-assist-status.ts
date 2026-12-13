"use client";

import type { AssistStatus } from "@/domain/assist";
import type { Result } from "@/domain/result";
import { assist } from "./api-client";
import { useRequest } from "./use-request";

/** Asked once per page load; a failed request is asked again next time. */
let pending: Promise<Result<AssistStatus>> | undefined;
const load = () =>
  (pending ??= assist.status().then((r) => {
    if (!r.ok) pending = undefined;
    return r;
  }));

/**
 * Which assistant features this server offers. Forms show a feature only once the server says it's on:
 * manual entry always works, so they never show one that will only fail.
 */
export function useAssistStatus() {
  return useRequest("assist", load).state;
}

/** True only when the server has confirmed the feature is on. */
export const isOn = (state: ReturnType<typeof useAssistStatus>, feature: keyof AssistStatus): boolean => state.status === "success" && state.data[feature];
