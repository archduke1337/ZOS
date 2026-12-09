import "server-only"

/**
 * Minimal in-memory fixed-window throttle for auth endpoints.
 *
 * Serverless instances do not share memory, so this is a friction layer, not
 * a hard boundary: it blunts casual spraying from a warm instance and pairs
 * with whatever limits the Appwrite project itself enforces. A shared store
 * (e.g. Upstash) is the upgrade path if abuse shows up.
 */
const buckets = new Map<string, { count: number; resetAt: number }>()

export function rateLimitExceeded(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return false
  }
  bucket.count += 1
  return bucket.count > limit
}

export function rateLimitClientKey(headers: Headers): string {
  const realIp = headers.get("x-real-ip")?.trim()
  if (realIp) return realIp
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  return forwarded || "unknown"
}
