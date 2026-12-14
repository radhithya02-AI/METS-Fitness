import { connect } from "@/data/client";
import { createRepositories } from "@/data/repositories";
import { fail } from "@/domain/result";
import { adaptersFromEnv } from "@/ai/adapters";
import { routerConfig } from "@/ai/router-config";
import { createApi, type Api } from "./api";
import { createAuth, sessionAuth, type Auth } from "./auth";
import { fdcLookup } from "./fdc";
import { respond } from "./http";

type Runtime = { api: Api; auth: Auth | null };

let runtime: Runtime | undefined;

const MIN_SECRET_LENGTH = 32;
const notConfigured = () => fail<string>("internal", "Sign-in isn't configured. Set DATABASE_URL, BETTER_AUTH_SECRET and BETTER_AUTH_URL.");

/** Wires Postgres and sign-in from the environment on first use. Missing config surfaces as a clear 500. */
function getRuntime(): Runtime {
  if (runtime) return runtime;
  const { DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, AUTH_IP_HEADER, FDC_API_KEY } = process.env;
  const db = DATABASE_URL ? connect(DATABASE_URL) : null;
  const auth =
    db && BETTER_AUTH_SECRET && BETTER_AUTH_SECRET.length >= MIN_SECRET_LENGTH && BETTER_AUTH_URL
      ? createAuth(db, { secret: BETTER_AUTH_SECRET, baseURL: BETTER_AUTH_URL, ipHeader: AUTH_IP_HEADER || undefined })
      : null;
  runtime = {
    auth,
    api: createApi({
      repos: db && createRepositories(db),
      authenticate: auth ? sessionAuth(auth) : async () => notConfigured(),
      now: () => new Date(),
      // Model keys and the USDA key come from the environment only. A missing key drops that route.
      assist: { adapters: adaptersFromEnv(process.env), config: routerConfig, foods: FDC_API_KEY ? fdcLookup(FDC_API_KEY) : null },
    }),
  };
  return runtime;
}

export const getApi = (): Api => getRuntime().api;

/** Better Auth's own endpoints under /api/auth (sign-up, sign-in, sign-out, session). */
export async function handleAuth(request: Request): Promise<Response> {
  const { auth } = getRuntime();
  return auth ? auth.handler(request) : respond(notConfigured());
}
