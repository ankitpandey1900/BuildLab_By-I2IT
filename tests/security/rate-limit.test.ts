import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { RateLimitError } from "../../src/lib/errors";
import {
  assertRateLimit,
  assertRateLimitAsync,
  checkRateLimit,
  resetInMemoryRateLimitStore,
} from "../../src/lib/rate-limit";

const ORIGINAL_ENV = { ...process.env };
const ORIGINAL_FETCH = globalThis.fetch;

describe("rate limiting", () => {
  afterEach(() => {
    resetInMemoryRateLimitStore();
    process.env = { ...ORIGINAL_ENV };
    globalThis.fetch = ORIGINAL_FETCH;
  });

  it("enforces in-memory sliding window and throws 429 with Retry-After", () => {
    const key = "test:in-memory";
    assert.equal(checkRateLimit(key, 2, 60_000).remaining, 1);
    assert.equal(checkRateLimit(key, 2, 60_000).remaining, 0);

    assert.throws(
      () => assertRateLimit(key, 2, 60_000),
      (err: unknown) => {
        assert.ok(err instanceof RateLimitError);
        assert.equal(err.statusCode, 429);
        assert.ok(Number(err.headers?.["Retry-After"]) >= 1);
        return true;
      }
    );
  });

  it("uses Redis REST storage when configured and blocks when limit reached", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
    process.env.UPSTASH_REDIS_REST_TOKEN = "secret-token";

    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response(
        JSON.stringify([
          { result: 0 },
          { result: 5 },
          { result: ["member", String(Date.now() - 10_000)] },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    await assert.rejects(
      () => assertRateLimitAsync("test:redis", 5, 60_000),
      (err: unknown) => {
        assert.ok(err instanceof RateLimitError);
        assert.equal(err.statusCode, 429);
        assert.ok(Number(err.headers?.["Retry-After"]) >= 1);
        return true;
      }
    );
    assert.equal(calls, 1);
  });
});
