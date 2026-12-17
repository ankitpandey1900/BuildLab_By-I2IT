import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { getReadiness, getServerEnv } from "../../src/lib/env";

const ORIGINAL_ENV = { ...process.env };

function setValidBaseEnv(overrides: Record<string, string | undefined> = {}) {
  process.env = {
    ...ORIGINAL_ENV,
    NEXT_PHASE: undefined,
    BETTER_AUTH_SECRET: "a-very-long-test-secret-with-more-than-32-chars",
    BETTER_AUTH_URL: "http://localhost:3000",
    DATABASE_URL: "postgresql://user:pass@localhost:5432/buildlab",
    COLLEGE_EMAIL_DOMAIN: "isquareit.edu.in",
    GITHUB_CLIENT_ID: "",
    GITHUB_CLIENT_SECRET: "",
    GITHUB_WEBHOOK_SECRET: "",
    DEMO_LOGIN_ENABLED: "false",
    UPSTASH_REDIS_REST_URL: "",
    UPSTASH_REDIS_REST_TOKEN: "",
    ...overrides,
  };
}

describe("env validation", () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("parses valid runtime env and defaults DEMO_LOGIN_ENABLED to false", () => {
    setValidBaseEnv({ DEMO_LOGIN_ENABLED: undefined });
    const env = getServerEnv();
    assert.equal(env.DEMO_LOGIN_ENABLED, false);
    assert.equal(env.COLLEGE_EMAIL_DOMAIN, "isquareit.edu.in");
  });

  it("fails fast on invalid DEMO_LOGIN_ENABLED value", () => {
    setValidBaseEnv({ DEMO_LOGIN_ENABLED: "maybe" });
    assert.throws(() => getServerEnv());
    assert.equal(getReadiness().success, false);
  });

  it("fails fast when GITHUB_CLIENT_ID is set without GITHUB_CLIENT_SECRET", () => {
    setValidBaseEnv({ GITHUB_CLIENT_ID: "client-123", GITHUB_CLIENT_SECRET: "" });
    assert.throws(() => getServerEnv());
  });

  it("fails fast when UPSTASH_REDIS_REST_URL is set without UPSTASH_REDIS_REST_TOKEN", () => {
    setValidBaseEnv({
      UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "",
    });
    assert.throws(() => getServerEnv());
  });

  it("applies buildFallback only during phase-production-build", () => {
    process.env = {
      ...ORIGINAL_ENV,
      NEXT_PHASE: undefined,
      BETTER_AUTH_SECRET: "",
      DATABASE_URL: "",
    };
    assert.throws(() => getServerEnv());

    process.env.NEXT_PHASE = "phase-production-build";
    const buildEnv = getServerEnv();
    assert.equal(buildEnv.DEMO_LOGIN_ENABLED, false);
    assert.equal(buildEnv.BETTER_AUTH_URL, "http://localhost:3000");
  });
});
