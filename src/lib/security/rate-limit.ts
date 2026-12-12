/**
 * Sliding-window rate limiter with bounded memory and safe client IP extraction.
 */

interface BucketEntry {
  timestamps: number[];
}

const MAX_BUCKETS = 10_000;
const buckets = new Map<string, BucketEntry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function getClientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstHop = forwarded.split(",")[0]?.trim();
    if (firstHop) return firstHop.slice(0, 64);
  }

  return "unknown";
}

function pruneOldBuckets(nowMs: number, windowMs: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  const cutoff = nowMs - windowMs;
  for (const [k, entry] of buckets.entries()) {
    if (entry.timestamps.length === 0 || (entry.timestamps[entry.timestamps.length - 1] ?? 0) <= cutoff) {
      buckets.delete(k);
    }
    if (buckets.size < MAX_BUCKETS * 0.8) break;
  }
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  nowMs = Date.now(),
): RateLimitResult {
  pruneOldBuckets(nowMs, windowMs);

  const entry = buckets.get(key) ?? { timestamps: [] };
  const cutoff = nowMs - windowMs;
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    buckets.set(key, entry);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  entry.timestamps.push(nowMs);
  buckets.set(key, entry);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimiterForTests(): void {
  buckets.clear();
}
