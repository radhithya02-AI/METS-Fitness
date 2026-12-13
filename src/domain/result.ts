import { z } from "zod";

const ERROR_CODES = [
  "validation",
  "conflict",
  "not_found",
  "unauthorized",
  "network",
  "ai_unavailable",
  "rate_limited",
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

const RETRYABLE: ReadonlySet<ErrorCode> = new Set(["network", "ai_unavailable", "rate_limited"]);

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });

export function fail<T = never>(
  code: ErrorCode,
  message: string,
  fieldErrors?: Record<string, string[]>,
  retryable = RETRYABLE.has(code),
): Result<T> {
  return { ok: false, error: { code, message, retryable, ...(fieldErrors && { fieldErrors }) } };
}

/** Plain wording for the common issues people hit in forms; schema-specific messages pass through. */
function message(issue: z.core.$ZodIssue): string {
  switch (issue.code) {
    case "invalid_type":
      return issue.input === undefined || issue.input === "" ? "Required." : issue.expected === "number" ? "Enter a number." : issue.message;
    case "too_small":
      if (issue.origin === "number") return issue.inclusive ? `Must be at least ${issue.minimum}.` : `Must be more than ${issue.minimum}.`;
      if (issue.origin === "string") return issue.minimum === 1 ? "Required." : `Use at least ${issue.minimum} characters.`;
      return issue.message;
    case "too_big":
      if (issue.origin === "number") return issue.inclusive ? `Must be at most ${issue.maximum}.` : `Must be less than ${issue.maximum}.`;
      if (issue.origin === "string") return `Use at most ${issue.maximum} characters.`;
      return issue.message;
    default:
      return issue.message;
  }
}

/** Turns Zod issues into `{ "items.0.kcal": ["..."] }` so forms can show errors next to fields. */
function validationError<T = never>(error: z.ZodError): Result<T> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.join(".") : "_root";
    (fieldErrors[key] ??= []).push(message(issue));
  }
  return fail("validation", "Some fields need attention.", fieldErrors);
}

/** Parses unknown input with a schema and returns a Result instead of throwing. */
export function parseWith<S extends z.ZodType>(schema: S, input: unknown): Result<z.output<S>> {
  const parsed = schema.safeParse(input, { reportInput: true });
  return parsed.success ? ok(parsed.data) : validationError(parsed.error);
}

/** A soft limit was crossed: the save goes through, and the UI asks the user to confirm. */
export type Warning = { code: string; message: string; path?: string };
