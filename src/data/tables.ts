import { sql } from "drizzle-orm";
import { date, index, integer, jsonb, pgTable, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth-tables";

/**
 * Every entity table has the same shape: indexed columns for ownership, day and concurrency,
 * plus `data`, the Zod-validated entity. Nested parts (meal items, workout sets) live inside it.
 */
const recordColumns = () => ({
  id: uuid("id").primaryKey(),
  /** Deleting the account deletes every record it owns, in the same statement. */
  userId: uuid("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  localDate: date("local_date", { mode: "string" }),
  /** Owning record for child rows, e.g. the habit a habit log belongs to. */
  parentId: uuid("parent_id"),
  data: jsonb("data").notNull(),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

const live = sql`deleted_at IS NULL`;

const recordTable = (name: string) =>
  pgTable(name, recordColumns(), (t) => [index(`${name}_user_date_idx`).on(t.userId, t.localDate)]);

export const profiles = pgTable("profiles", recordColumns(), (t) => [uniqueIndex("profiles_one_per_user").on(t.userId).where(live)]);
export const targets = recordTable("nutrition_targets");
export const exercises = recordTable("exercises");
export const habits = recordTable("habits");
export const customFoods = recordTable("custom_foods");
export const trainingPlans = recordTable("training_plans");
export const workouts = recordTable("workouts");
export const meals = recordTable("meals");
export const weights = recordTable("weight_logs");
export const habitLogs = pgTable("habit_logs", recordColumns(), (t) => [
  index("habit_logs_user_date_idx").on(t.userId, t.localDate),
  uniqueIndex("habit_logs_one_per_day").on(t.userId, t.parentId, t.localDate).where(live),
]);

export type RecordTable = typeof meals;
