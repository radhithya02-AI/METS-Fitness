import { connect } from "@/data/client";
import { createRepositories } from "@/data/repositories";
import { createApi, type Api } from "./api";
import { devAuth } from "./auth";

let api: Api | undefined;

/** The process-wide API, wired to Postgres from DATABASE_URL on first use. */
export function getApi(): Api {
  if (!api) {
    const url = process.env.DATABASE_URL;
    api = createApi({ repos: url ? createRepositories(connect(url)) : null, authenticate: devAuth(process.env), now: () => new Date() });
  }
  return api;
}
