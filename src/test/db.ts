import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { user } from "@/data/auth-tables";
import type { Database } from "@/data/repository";
import { OTHER_USER, USER } from "./fixtures";

/** A fresh in-process Postgres with the real migrations applied, and accounts for the fixture users (records need an owner). */
export async function testDb(): Promise<Database> {
  const db = drizzle(new PGlite());
  await migrate(db, { migrationsFolder: "drizzle" });
  await db.insert(user).values([USER, OTHER_USER].map((id, i) => ({ id, name: `User ${i + 1}`, email: `user${i + 1}@fixtures.test` })));
  return db as unknown as Database;
}
