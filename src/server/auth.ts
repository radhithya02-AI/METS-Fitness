import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import * as authTables from "@/data/auth-tables";
import type { Database } from "@/data/repository";
import { fail, ok, type Result } from "@/domain/result";

/** Resolves the signed-in user's id from the request's session cookie. */
export type Authenticate = (request: Request) => Promise<Result<string>>;

export type AuthConfig = {
  /** Signs session cookies. At least 32 random characters, kept out of git. */
  secret: string;
  /** Public origin of the app, e.g. http://localhost:3000. Requests from other origins are refused. */
  baseURL: string;
  /**
   * Header holding the client IP for sign-in rate limits. It must be one the host overwrites on every
   * request (e.g. `x-vercel-forwarded-for` on Vercel); a header the client can set lets attackers dodge the limit.
   */
  ipHeader?: string | undefined;
};

const DAY_S = 86_400;
const MINUTE_S = 60;

/**
 * Email and password sign-in with Better Auth. Users, sessions and password hashes live in our own
 * Postgres; sessions are opaque tokens in an httpOnly, SameSite=Lax cookie.
 */
export function createAuth(db: Database, { ipHeader, ...config }: AuthConfig) {
  // A blank value (e.g. copied from .env.example) falls back to the default instead of breaking sign-in.
  const header = ipHeader?.trim() || "x-forwarded-for";
  return betterAuth({
    ...config,
    basePath: "/api/auth",
    database: drizzleAdapter(db, { provider: "pg", schema: authTables }),
    emailAndPassword: { enabled: true, minPasswordLength: 10, maxPasswordLength: 128, autoSignIn: true },
    // POST /api/auth/delete-user. Every record the account owns goes with it through ON DELETE CASCADE (migration 0002).
    user: { deleteUser: { enabled: true } },
    hooks: {
      // Better Auth would accept a recent session alone; deleting everything should always take the password.
      before: createAuthMiddleware(async (ctx) => {
        // Same truthiness test Better Auth uses to choose its password branch, so "" can't slip past to the session-only path.
        if (ctx.path === "/delete-user" && !ctx.body?.password) {
          throw new APIError("BAD_REQUEST", { code: "PASSWORD_REQUIRED", message: "Enter your password to delete your account." });
        }
      }),
    },
    // No cookie cache: every request checks the session table, so a sign-out revokes the cookie at once.
    session: { expiresIn: 30 * DAY_S, updateAge: DAY_S },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: MINUTE_S,
      max: 100,
      // delete-user checks a password too, so it gets the sign-in limit; otherwise a session could guess faster.
      customRules: { "/sign-in/email": { window: MINUTE_S, max: 5 }, "/sign-up/email": { window: MINUTE_S, max: 5 }, "/delete-user": { window: MINUTE_S, max: 5 } },
    },
    // Explicit so tests run the same origin (CSRF) check as production; Better Auth skips it under test runners by default.
    advanced: { database: { generateId: "uuid" }, disableOriginCheck: false, ipAddress: { ipAddressHeaders: [header] } },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;

export function sessionAuth(auth: Auth): Authenticate {
  return async (request) => {
    const session = await auth.api.getSession({ headers: request.headers });
    return session ? ok(session.user.id) : fail("unauthorized", "Please sign in.");
  };
}

type Env = Record<string, string | undefined>;

/**
 * Public origin and client-IP header from the environment. Explicit values win. On Vercel they default to the
 * production domain and Vercel's own forwarded-for header, so a deploy needs only DATABASE_URL and a secret.
 */
export function authEnv(env: Env): { baseURL: string | undefined; ipHeader: string | undefined } {
  const vercelHost = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return {
    baseURL: env.BETTER_AUTH_URL?.trim() || (vercelHost ? `https://${vercelHost}` : undefined),
    ipHeader: env.AUTH_IP_HEADER?.trim() || (env.VERCEL ? "x-vercel-forwarded-for" : undefined),
  };
}
