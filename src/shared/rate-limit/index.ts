type Bucket = { count: number; resetAt: number };

const globalForRateLimit = globalThis as typeof globalThis & {
  __iiRateLimitBuckets?: Map<string, Bucket>;
};

const buckets = (globalForRateLimit.__iiRateLimitBuckets ??= new Map<string, Bucket>());

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetAt: number;
};

export function checkRateLimit(
  bucketKey: string,
  options: { limit: number; windowMs: number; now?: number },
): RateLimitResult {
  const now = options.now ?? Date.now();
  if (buckets.size > 5000) {
    for (const [k, b] of buckets.entries()) {
      if (b.resetAt <= now) buckets.delete(k);
    }
  }

  const current = buckets.get(bucketKey);
  if (!current || current.resetAt <= now) {
    const fresh: Bucket = { count: 1, resetAt: now + options.windowMs };
    buckets.set(bucketKey, fresh);
    return {
      allowed: true,
      remaining: Math.max(0, options.limit - 1),
      resetAt: fresh.resetAt,
    };
  }

  if (current.count >= options.limit) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: current.resetAt,
    };
  }

  current.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, options.limit - current.count),
    resetAt: current.resetAt,
  };
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}
