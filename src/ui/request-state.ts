import type { AppError, Result } from "@/domain/result";

/** Every async view is in exactly one of these states; "empty" is decided per card from the data. */
export type RequestState<T> = { status: "loading" } | { status: "success"; data: T } | { status: "error"; error: AppError };

export const fromResult = <T>(r: Result<T>): RequestState<T> =>
  r.ok ? { status: "success", data: r.value } : { status: "error", error: r.error };
