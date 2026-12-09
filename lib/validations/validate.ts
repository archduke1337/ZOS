import { z } from "zod"
import { AppError } from "@/lib/errors"

/**
 * Server-side validation helpers.
 *
 * Forms validate on the client, but server actions are public endpoints and
 * must never trust their arguments. These helpers reuse the shared schemas in
 * this directory and normalize failures into `AppError("invalid")` so callers
 * get a consistent error contract.
 */

export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0]
  if (!issue) return "That request was not valid."
  const field = issue.path.join(".")
  return field ? `${field}: ${issue.message}` : issue.message
}

export function parseInput<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data)
  if (!result.success) throw new AppError("invalid", firstIssue(result.error))
  return result.data
}

/**
 * Validate a full payload (create actions). Returns the parsed output so
 * callers build stored payloads from schema defaults/coercions instead of
 * hand-deriving them (the previous discard-and-rederive pattern drifted).
 */
export function assertInput<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  return parseInput(schema, data)
}

/**
 * Validate and build a partial update from fields in the schema.
 * Null clears a stored value without triggering defaults for omitted fields.
 */
export function assertUpdate(
  schema: z.ZodObject<Record<string, z.ZodType>>,
  data: Record<string, unknown>,
): Record<string, unknown> {
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw new AppError("invalid", "That request was not valid.")
  }

  const fields = schema.shape
  const update: Record<string, unknown> = {}
  const values: Record<string, unknown> = {}
  const shape: Record<string, z.ZodType> = {}

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || !Object.hasOwn(fields, key)) continue
    if (value === null) {
      update[key] = null
    } else {
      values[key] = value
      shape[key] = fields[key]
    }
  }
  return { ...update, ...parseInput(z.object(shape), values) }
}
