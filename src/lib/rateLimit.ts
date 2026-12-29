/**
 * Client-side token-bucket rate limiter for sensitive operations
 * (project create/delete, account deletion, auth attempts).
 *
 * NOTE: this is a UX guard, not a security boundary — it only slows
 * down a single browser tab. True enforcement must happen server-side
 * (Supabase Edge Functions / API gateway). See docs/SECURITY_ARCHITECTURE.md.
 */

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

/**
 * Returns true if the action is allowed, false if the caller is over
 * the limit for this window. `key` should identify the operation
 * (e.g. 'project-create'), optionally scoped per-user.
 */
export function rateLimit(
  key: string,
  limit = 10,
  windowMs = 60_000,
): boolean {
  const now = Date.now()
  const bucket = buckets.get(key)
  if (!bucket || now >= bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  if (bucket.count >= limit) return false
  bucket.count++
  return true
}
