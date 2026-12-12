import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from "@/data/repository";

/** A fresh in-process Postgres with the real migrations applied. */
export async function testDb(): Promise<Database> {
  const db = drizzle(new PGlite());
  await migrate(db, { migrationsFolder: "drizzle" });
  return db as unknown as Database;
}
