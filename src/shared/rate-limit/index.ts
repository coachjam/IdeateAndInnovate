import { NextResponse } from "next/server";

type Bucket = { count: number; resetAt: number };

const globalForRateLimit = globalThis as typeof globalThis & {
  __iiRateLimitBuckets?: Map<string, Bucket>;
};

const buckets = (globalForRateLimit.__iiRateLimitBuckets ??= new Map<string, Bucket>());

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  limit: number;
};

export const RATE_LIMIT_RULES = {
  AUTH_SIGNIN: { limit: 10, maxRequests: 10, windowMs: 60_000 },
  PUBLIC_ATTENDANCE: { limit: 30, maxRequests: 30, windowMs: 60_000 },
  PUBLIC_CERTIFICATES: { limit: 30, maxRequests: 30, windowMs: 60_000 },
  PUBLIC_REGISTRATION: { limit: 20, maxRequests: 20, windowMs: 60_000 },
  PARTNERSHIP_SUBMISSION: { limit: 15, maxRequests: 15, windowMs: 60_000 },
  DP_GENERATION: { limit: 15, maxRequests: 15, windowMs: 60_000 },
  DEFAULT_PUBLIC: { limit: 60, maxRequests: 60, windowMs: 60_000 },
} as const;

export function checkRateLimit(
  bucketKey: string,
  options: { limit?: number; maxRequests?: number; windowMs: number; now?: number },
): RateLimitResult & { retryAfterSeconds: number } {
  const limit = options.limit ?? options.maxRequests ?? 60;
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
    const retryAfterSeconds = Math.max(1, Math.ceil((fresh.resetAt - now) / 1000));
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      resetAt: fresh.resetAt,
      limit,
      retryAfterSeconds,
    };
  }

  if (current.count >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      resetAt: current.resetAt,
      limit,
      retryAfterSeconds,
    };
  }

  current.count += 1;
  const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
  return {
    allowed: true,
    remaining: Math.max(0, limit - current.count),
    resetAt: current.resetAt,
    limit,
    retryAfterSeconds,
  };
}

export function getClientIp(request: Request): string {
  const xForwardedFor = request.headers.get("x-forwarded-for");
  if (xForwardedFor) {
    const firstIp = xForwardedFor.split(",")[0].trim();
    if (firstIp) return firstIp;
  }
  const xRealIp = request.headers.get("x-real-ip");
  if (xRealIp) return xRealIp.trim();
  return "127.0.0.1";
}

export function enforceRateLimit(
  request: Request,
  scopeOrRule: keyof typeof RATE_LIMIT_RULES | { name?: string; limit?: number; maxRequests?: number; windowMs: number },
  identifier?: string,
): NextResponse | null {
  const rule =
    typeof scopeOrRule === "string"
      ? RATE_LIMIT_RULES[scopeOrRule]
      : scopeOrRule;
  const scopeName =
    typeof scopeOrRule === "string"
      ? scopeOrRule
      : (scopeOrRule.name ?? "custom");
  const ip = identifier || getClientIp(request);
  const bucketKey = `${scopeName}:${ip}`;
  const result = checkRateLimit(bucketKey, rule);

  if (!result.allowed) {
    const retryAfterSec = result.retryAfterSeconds;
    return NextResponse.json(
      {
        ok: false,
        error: "Too many requests. Please slow down and try again shortly.",
        retryAfter: retryAfterSec,
      },
      {
        status: 429,
        headers: {
          "X-RateLimit-Limit": String(result.limit),
          "X-RateLimit-Remaining": String(result.remaining),
          "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
          "Retry-After": String(retryAfterSec),
        },
      },
    );
  }

  return null;
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}

export const resetMemoryRateLimitState = resetRateLimitsForTests;
