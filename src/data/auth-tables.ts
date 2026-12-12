import { bigint, boolean, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Sign-in tables in the shape Better Auth expects (user, session, account, verification, rateLimit).
 * Ids are UUIDs so `user.id` is the same value every entity table stores in `user_id`.
 */
const id = () => uuid("id").primaryKey().defaultRandom();
const stamps = () => ({
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const user = pgTable("auth_users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  ...stamps(),
});

const owner = () => uuid("user_id").notNull().references(() => user.id, { onDelete: "cascade" });

export const session = pgTable("auth_sessions", {
  id: id(),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: owner(),
  ...stamps(),
}, (t) => [index("auth_sessions_user_idx").on(t.userId)]);

export const account = pgTable("auth_accounts", {
  id: id(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: owner(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  /** Password hash for email sign-in (scrypt, written by Better Auth). */
  password: text("password"),
  ...stamps(),
}, (t) => [index("auth_accounts_user_idx").on(t.userId)]);

export const verification = pgTable("auth_verifications", {
  id: id(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ...stamps(),
}, (t) => [index("auth_verifications_identifier_idx").on(t.identifier)]);

/** Stored in Postgres so limits hold across server instances. */
export const rateLimit = pgTable("auth_rate_limits", {
  id: id(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});
