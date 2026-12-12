"use client";

import { useEffect, useState } from "react";
import { fail, type Result } from "@/domain/result";
import { fromResult, type RequestState } from "./request-state";

/**
 * Loads when `key` changes (null waits). `reload` re-runs the same request, e.g. from a Retry button
 * or after a save. A response for an old key is dropped, so a slow earlier request never wins.
 */
export function useRequest<T>(key: string | null, load: (key: string) => Promise<Result<T>>) {
  const [state, setState] = useState<RequestState<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (key === null) return;
    let current = true;
    setState({ status: "loading" });
    load(key)
      .catch(() => fail<T>("internal", "Something went wrong loading this."))
      .then((r) => current && setState(fromResult(r)));
    return () => {
      current = false;
    };
    // `load` is a stable module-level function at every call site; re-running on it would refetch on each render.
  }, [key, attempt]);

  return { state, reload: () => setAttempt((n) => n + 1) };
}
