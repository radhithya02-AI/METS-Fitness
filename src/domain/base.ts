import { z } from "zod";
import { instantSchema, localDateSchema } from "./time";

/** UUID v7, generated on the client so a retried create is idempotent. */
export const idSchema = z.uuidv7();

const SOURCES = ["manual", "ai_parsed", "imported"] as const;

/** Rounds to a fixed number of decimals so totals don't drift from float noise. */
export const round = (value: number, decimals: number): number => {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
};

/** A bounded number stored at a fixed precision. */
export const fixed = (min: number, max: number, decimals: number) =>
  z.number().min(min).max(max).transform((v) => round(v, decimals));

export const text = (min: number, max: number) => z.string().trim().min(min).max(max);

/** Fields every log entry carries: when it happened (editable) and where it came from. */
export const logFields = {
  id: idSchema,
  occurredAt: instantSchema,
  localDate: localDateSchema,
  source: z.enum(SOURCES).default("manual"),
};

/** Server-owned fields. Never accepted from a request body. */
export const serverFieldsSchema = z.object({
  userId: z.uuid(),
  version: z.number().int().min(1),
  createdAt: instantSchema,
  updatedAt: instantSchema,
  deletedAt: instantSchema.nullable(),
});
export type ServerFields = z.infer<typeof serverFieldsSchema>;
