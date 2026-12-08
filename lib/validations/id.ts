import { z } from "zod"

export const idSchema = z.string().min(1).max(36)
export const uuidSchema = z.string().uuid()

/** Required reference id with the field's own message (trimmed, ≤ 36 chars). */
export function refId(message: string) {
  return z.string().trim().min(1, message).max(36)
}

/** Optional reference id; empty string means "not set" in the forms. */
export function optionalRefId() {
  return z.string().trim().max(36).optional()
}
