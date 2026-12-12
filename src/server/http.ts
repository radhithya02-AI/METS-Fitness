import type { ErrorCode, Result, Warning } from "@/domain/result";

const STATUS: Record<ErrorCode, number> = {
  validation: 400,
  unauthorized: 401,
  not_found: 404,
  conflict: 409,
  network: 502,
  ai_unavailable: 503,
  rate_limited: 429,
  internal: 500,
};

/** The one response envelope: `{ data, warnings? }` on success, `{ error }` on failure. */
export function respond<T>(result: Result<T>, successStatus = 200, warnings: Warning[] = []): Response {
  if (!result.ok) return Response.json({ error: result.error }, { status: STATUS[result.error.code] });
  return Response.json({ data: result.value, ...(warnings.length && { warnings }) }, { status: successStatus });
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}
