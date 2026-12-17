import { RateLimitError } from "@/lib/errors";

/**
 * Configurable sliding-window rate limiter.
 * Uses Upstash / Redis REST when configured and falls back to an
 * in-memory sliding-window store for local development.
 */

interface RateLimitRecord {
  timestamps: number[];
}

const rateLimitStore = new Map<string, RateLimitRecord>();

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
  storage: "memory" | "redis";
}

interface RedisRestConfig {
  url: string;
  token: string;
}

function getRedisRestConfig(): RedisRestConfig | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

/**
 * Checks the in-memory sliding window for a rate-limit key.
 */
export function checkRateLimit(
  key: string,
  limit: number = 5,
  windowMs: number = 60 * 1000
): RateLimitResult {
  const now = Date.now();
  const record = rateLimitStore.get(key) ?? { timestamps: [] };
  const validTimestamps = record.timestamps.filter((ts) => now - ts < windowMs);

  if (validTimestamps.length >= limit) {
    const oldestTimestamp = validTimestamps[0];
    const resetSeconds = Math.max(1, Math.ceil((oldestTimestamp + windowMs - now) / 1000));
    rateLimitStore.set(key, { timestamps: validTimestamps });

    return {
      success: false,
      limit,
      remaining: 0,
      resetSeconds,
      storage: "memory",
    };
  }

  validTimestamps.push(now);
  rateLimitStore.set(key, { timestamps: validTimestamps });

  if (rateLimitStore.size > 1000) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (v.timestamps.every((ts) => now - ts >= windowMs)) {
        rateLimitStore.delete(k);
      }
    }
  }

  return {
    success: true,
    limit,
    remaining: limit - validTimestamps.length,
    resetSeconds: Math.ceil(windowMs / 1000),
    storage: "memory",
  };
}

/**
 * Synchronous in-memory rate-limit assertion.
 * Preserved for synchronous callers such as existing admin routes.
 */
export function assertRateLimit(
  key: string,
  limit: number = 5,
  windowMs: number = 60 * 1000,
  customMessage?: string
): void {
  const result = checkRateLimit(key, limit, windowMs);
  if (!result.success) {
    throw new RateLimitError(
      customMessage || `Too many requests. Please wait ${result.resetSeconds}s before retrying.`,
      result.resetSeconds
    );
  }
}

async function checkRedisSlidingWindow(
  config: RedisRestConfig,
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const now = Date.now();
  const windowStart = now - windowMs;
  const redisKey = `rl:${key}`;
  const member = `${now}:${Math.random().toString(36).slice(2, 10)}`;

  // Step 1: prune expired entries and check current count before inserting
  const checkRes = await fetch(`${config.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      ["ZREMRANGEBYSCORE", redisKey, 0, windowStart],
      ["ZCARD", redisKey],
      ["ZRANGE", redisKey, 0, 0, "WITHSCORES"],
    ]),
  });

  if (!checkRes.ok) {
    throw new Error(`Redis REST rate-limit check failed with status ${checkRes.status}`);
  }

  const checkPayload = (await checkRes.json()) as Array<{ result?: unknown; error?: string }>;
  const currentCount = Number(checkPayload?.[1]?.result ?? 0);

  if (currentCount >= limit) {
    const rangeResult = checkPayload?.[2]?.result;
    let oldestScore = now;
    if (Array.isArray(rangeResult) && rangeResult.length >= 2) {
      const parsedScore = Number(rangeResult[1]);
      if (Number.isFinite(parsedScore)) {
        oldestScore = parsedScore;
      }
    }
    const resetSeconds = Math.max(1, Math.ceil((oldestScore + windowMs - now) / 1000));
    return {
      success: false,
      limit,
      remaining: 0,
      resetSeconds,
      storage: "redis",
    };
  }

  // Step 2: record current hit and refresh TTL
  const writeRes = await fetch(`${config.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      ["ZADD", redisKey, now, member],
      ["PEXPIRE", redisKey, windowMs],
    ]),
  });

  if (!writeRes.ok) {
    throw new Error(`Redis REST rate-limit write failed with status ${writeRes.status}`);
  }

  return {
    success: true,
    limit,
    remaining: Math.max(0, limit - (currentCount + 1)),
    resetSeconds: Math.ceil(windowMs / 1000),
    storage: "redis",
  };
}

/**
 * Checks rate limit using Upstash / Redis REST when configured,
 * falling back to the in-memory sliding-window store in local development.
 */
export async function checkRateLimitAsync(
  key: string,
  limit: number = 5,
  windowMs: number = 60 * 1000
): Promise<RateLimitResult> {
  const redis = getRedisRestConfig();
  if (!redis) {
    return checkRateLimit(key, limit, windowMs);
  }

  try {
    return await checkRedisSlidingWindow(redis, key, limit, windowMs);
  } catch (err) {
    console.warn("Redis REST rate-limit error, falling back to in-memory store:", err);
    return checkRateLimit(key, limit, windowMs);
  }
}

/**
 * Async rate-limit assertion backed by Redis REST (when configured) or in-memory fallback.
 * Throws RateLimitError (HTTP 429 with Retry-After header) when exceeded.
 */
export async function assertRateLimitAsync(
  key: string,
  limit: number = 5,
  windowMs: number = 60 * 1000,
  customMessage?: string
): Promise<void> {
  const result = await checkRateLimitAsync(key, limit, windowMs);
  if (!result.success) {
    throw new RateLimitError(
      customMessage || `Too many requests. Please wait ${result.resetSeconds}s before retrying.`,
      result.resetSeconds
    );
  }
}

/**
 * Clears in-memory rate-limit entries (intended for tests).
 */
export function resetInMemoryRateLimitStore(): void {
  rateLimitStore.clear();
}
