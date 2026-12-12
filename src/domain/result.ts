import { z } from "zod";

const ERROR_CODES = [
  "validation",
  "conflict",
  "not_found",
  "unauthorized",
  "network",
  "ai_unavailable",
  "internal",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const appErrorSchema = z.object({
  code: z.enum(ERROR_CODES),
  message: z.string(),
  fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  retryable: z.boolean(),
});
export type AppError = z.infer<typeof appErrorSchema>;

export type Result<T> = { ok: true; value: T } | { ok: false; error: AppError };

const RETRYABLE: ReadonlySet<ErrorCode> = new Set(["network", "ai_unavailable"]);

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });

export function fail<T = never>(
  code: ErrorCode,
  message: string,
  fieldErrors?: Record<string, string[]>,
): Result<T> {
  return { ok: false, error: { code, message, retryable: RETRYABLE.has(code), ...(fieldErrors && { fieldErrors }) } };
}

/** Turns Zod issues into `{ "items.0.kcal": ["..."] }` so forms can show errors next to fields. */
function validationError<T = never>(error: z.ZodError): Result<T> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.join(".") : "_root";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fail("validation", "Some fields need attention.", fieldErrors);
}

/** Parses unknown input with a schema and returns a Result instead of throwing. */
export function parseWith<S extends z.ZodType>(schema: S, input: unknown): Result<z.output<S>> {
  const parsed = schema.safeParse(input);
  return parsed.success ? ok(parsed.data) : validationError(parsed.error);
}

/** A soft limit was crossed: the save goes through, and the UI asks the user to confirm. */
export type Warning = { code: string; message: string; path?: string };
