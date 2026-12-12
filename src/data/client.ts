import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { Database } from "./repository";

/** Production connection. Tests use an in-process Postgres (PGlite) instead. */
export function connect(databaseUrl: string): Database {
  return drizzle(postgres(databaseUrl, { max: 10 }));
}
