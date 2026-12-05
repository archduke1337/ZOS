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

function firstIssue(error: z.ZodError): string {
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

/** Validate a full payload (create actions) without using the parsed output. */
export function assertInput<S extends z.ZodTypeAny>(schema: S, data: unknown): void {
  parseInput(schema, data)
}

/**
 * Validate a partial update payload.
 *
 * Only keys that exist in the schema and are non-null are checked. `null` is a
 * legitimate Appwrite value (clearing a field), and unknown keys such as
 * denormalized columns are passed through untouched.
 */
export function assertUpdate<S extends z.ZodObject<z.ZodRawShape>>(
  schema: S,
  data: Record<string, unknown>,
): void {
  const shape = schema.shape
  const provided: Record<string, unknown> = {}
  const fieldSchemas: Record<string, z.ZodTypeAny> = {}

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue
    const fieldSchema = shape[key]
    if (!fieldSchema) continue
    provided[key] = value
    fieldSchemas[key] = fieldSchema
  }

  if (Object.keys(provided).length === 0) return
  parseInput(z.object(fieldSchemas), provided)
}
