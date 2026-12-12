import { and, asc, eq, gte, isNull, lte, type SQL } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { z } from "zod";
import { fail, ok, type Result } from "@/domain/result";
import type { ServerFields } from "@/domain/base";
import type { RecordTable } from "./tables";

export type Database = PgDatabase<PgQueryResultHKT>;

type Stored<T> = T & ServerFields;

type ListQuery = { from?: string; to?: string; parentId?: string };

export interface Repository<T extends { id: string }> {
  /** Idempotent: creating the same id twice returns the first record. */
  create(userId: string, value: T): Promise<Result<Stored<T>>>;
  get(userId: string, id: string): Promise<Result<Stored<T>>>;
  list(userId: string, query?: ListQuery): Promise<Stored<T>[]>;
  /** Fails with `conflict` when `expectedVersion` is stale. */
  update(userId: string, id: string, expectedVersion: number, value: T): Promise<Result<Stored<T>>>;
  remove(userId: string, id: string, expectedVersion: number): Promise<Result<Stored<T>>>;
}

type Keys<T> = { localDate?: (v: T) => string; parentId?: (v: T) => string };

const UNIQUE_VIOLATION = "23505";

function isUniqueViolation(e: unknown): boolean {
  for (let cur = e; cur && typeof cur === "object"; cur = (cur as { cause?: unknown }).cause) {
    if ((cur as { code?: unknown }).code === UNIQUE_VIOLATION) return true;
  }
  return false;
}

const notFound = () => fail("not_found", "That entry doesn't exist or was deleted.");
const stale = () => fail("conflict", "This entry changed on another device. Reload to see the latest version.");

export function createRepository<S extends z.ZodType<{ id: string }>>(
  db: Database,
  table: RecordTable,
  schema: S,
  keys: Keys<z.output<S>> = {},
): Repository<z.output<S>> {
  type T = z.output<S>;
  type Row = typeof table.$inferSelect;

  /** Re-validates on read so a stale or corrupt row fails loudly instead of reaching the UI. */
  const toStored = (row: Row): Stored<T> => ({
    ...(schema.parse(row.data) as T),
    userId: row.userId,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
  });

  const columnsFor = (value: T) => ({
    data: value,
    localDate: keys.localDate?.(value) ?? null,
    parentId: keys.parentId?.(value) ?? null,
  });

  const owned = (userId: string, id: string) => and(eq(table.id, id), eq(table.userId, userId));

  async function find(userId: string, id: string): Promise<Row | undefined> {
    const [row] = await db.select().from(table).where(owned(userId, id));
    return row;
  }

  async function get(userId: string, id: string): Promise<Result<Stored<T>>> {
    const row = await find(userId, id);
    return row && !row.deletedAt ? ok(toStored(row)) : notFound();
  }

  /** Tells "gone" from "stale" after a guarded write touched no row. */
  async function explainMiss(userId: string, id: string): Promise<Result<never>> {
    const row = await find(userId, id);
    return !row || row.deletedAt ? notFound() : stale();
  }

  return {
    async create(userId, value) {
      try {
        const [row] = await db
          .insert(table)
          .values({ id: value.id, userId, ...columnsFor(value) })
          .onConflictDoNothing({ target: table.id })
          .returning();
        if (row) return ok(toStored(row));
      } catch (e) {
        if (isUniqueViolation(e)) return fail("conflict", "An entry like this already exists.");
        throw e;
      }
      // The id already exists: a retried request returns the original; another user's id is a conflict.
      const existing = await find(userId, value.id);
      return existing ? ok(toStored(existing)) : fail("conflict", "This id is already in use.");
    },

    get,

    async list(userId, query = {}) {
      const where: SQL[] = [eq(table.userId, userId), isNull(table.deletedAt)];
      if (query.from) where.push(gte(table.localDate, query.from));
      if (query.to) where.push(lte(table.localDate, query.to));
      if (query.parentId) where.push(eq(table.parentId, query.parentId));
      const rows = await db.select().from(table).where(and(...where)).orderBy(asc(table.localDate), asc(table.createdAt));
      return rows.map(toStored);
    },

    async update(userId, id, expectedVersion, value) {
      if (value.id !== id) return fail("validation", "The id in the body doesn't match the URL.", { id: ["Must match the URL."] });
      const [row] = await db
        .update(table)
        .set({ ...columnsFor(value), version: expectedVersion + 1, updatedAt: new Date() })
        .where(and(owned(userId, id), eq(table.version, expectedVersion), isNull(table.deletedAt)))
        .returning();
      return row ? ok(toStored(row)) : explainMiss(userId, id);
    },

    async remove(userId, id, expectedVersion) {
      const now = new Date();
      const [row] = await db
        .update(table)
        .set({ deletedAt: now, updatedAt: now, version: expectedVersion + 1 })
        .where(and(owned(userId, id), eq(table.version, expectedVersion), isNull(table.deletedAt)))
        .returning();
      return row ? ok(toStored(row)) : explainMiss(userId, id);
    },
  };
}
