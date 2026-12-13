import { z } from "zod";
import { fail, ok, type Result } from "@/domain/result";

const sessionName = z.object({ user: z.object({ name: z.string() }) }).nullable();
const authError = z.object({ message: z.string().optional(), code: z.string().optional() });

/** Friendlier wording for the sign-in errors people actually hit. */
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't match.",
  USER_ALREADY_EXISTS: "An account with this email already exists. Sign in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "An account with this email already exists. Sign in instead.",
  PASSWORD_TOO_SHORT: "Use at least 10 characters for your password.",
  PASSWORD_TOO_LONG: "Use at most 128 characters for your password.",
  INVALID_EMAIL: "Check the email address.",
  INVALID_PASSWORD: "That password isn't right.",
};

/** POSTs to a Better Auth endpoint under /api/auth. The session cookie is set by the response. */
async function post(path: string, body: unknown, fetcher: typeof fetch, fallback = "Sign-in failed. Try again."): Promise<Result<null>> {
  let res: Response;
  try {
    res = await fetcher(`/api/auth${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    return fail("network", "Can't reach the server. Check your connection.");
  }
  if (res.ok) return ok(null);
  if (res.status === 429) return fail("validation", "Too many attempts. Wait a minute and try again.");
  const e = authError.catch({}).parse(await res.json().catch(() => undefined));
  const message = (e.code && MESSAGES[e.code]) || e.message || fallback;
  return fail(res.status >= 500 ? "internal" : "unauthorized", message);
}

export function authClient(fetcher: typeof fetch = (input, init) => fetch(input, init)) {
  return {
    signIn: (email: string, password: string) => post("/sign-in/email", { email, password }, fetcher),
    signUp: (name: string, email: string, password: string) => post("/sign-up/email", { name, email, password }, fetcher),
    signOut: () => post("/sign-out", {}, fetcher),
    /** Deletes the account and, on the server, every log it owns. Needs the current password. */
    deleteAccount: (password: string) => post("/delete-user", { password }, fetcher, "Couldn't delete the account. Sign in again and retry."),
    /** Asks the server for the session, which also renews the cookie as the 30-day session rolls forward. */
    refreshSession: () => fetcher("/api/auth/get-session").then(() => undefined, () => undefined),
    /** The signed-in account's name, used to prefill the profile. Null when unknown. */
    accountName: async (): Promise<string | null> => {
      const res = await fetcher("/api/auth/get-session").catch(() => null);
      const body = res?.ok ? await res.json().catch(() => null) : null;
      return sessionName.catch(null).parse(body)?.user.name ?? null;
    },
  };
}

/** Where to go after sign-in: only a path on this site, so `?next=` can't send people elsewhere (e.g. `/\\evil.com`). */
export function safeNext(next: string | null, origin: string): string {
  if (!next) return "/";
  const url = new URL(next, origin);
  return url.origin === origin ? url.pathname + url.search : "/";
}
