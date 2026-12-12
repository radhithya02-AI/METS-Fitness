import { z } from "zod";
import { fail, ok, type Result } from "@/domain/result";

/** Resolves the signed-in user. The production provider is chosen with hosting (see README). */
export type Authenticate = (request: Request) => Promise<Result<string>>;

/** Development only: every request acts as DEV_USER_ID. Always refuses in production. */
export function devAuth(env: { NODE_ENV?: string; DEV_USER_ID?: string }): Authenticate {
  return async () => {
    if (env.NODE_ENV === "production") return fail("unauthorized", "Sign-in isn't set up yet.");
    const id = z.uuid().safeParse(env.DEV_USER_ID);
    return id.success ? ok(id.data) : fail("unauthorized", "Set DEV_USER_ID in .env to run locally.");
  };
}
