import { z } from "zod";

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).optional()
);

const optionalUrl = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().url().optional()
);

const optionalEmail = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().email().optional()
);

const booleanFlag = (defaultValue: boolean) =>
  z.preprocess((value) => {
    if (value === undefined || (typeof value === "string" && value.trim() === "")) {
      return defaultValue;
    }
    if (typeof value === "boolean") return value;
    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      if (normalized === "true") return true;
      if (normalized === "false") return false;
    }
    return value;
  }, z.boolean());

const schema = z
  .object({
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters."),
    BETTER_AUTH_URL: z.string().url("BETTER_AUTH_URL must be a valid URL."),
    DATABASE_URL: z.string().url("DATABASE_URL must be a valid database URL."),
    DIRECT_URL: optionalUrl,
    COLLEGE_EMAIL_DOMAIN: z.string().trim().min(3).default("isquareit.edu.in"),
    GITHUB_CLIENT_ID: optionalNonEmptyString,
    GITHUB_CLIENT_SECRET: optionalNonEmptyString,
    GITHUB_WEBHOOK_SECRET: optionalNonEmptyString,
    DEMO_LOGIN_ENABLED: booleanFlag(false),
    UPSTASH_REDIS_REST_URL: optionalUrl,
    UPSTASH_REDIS_REST_TOKEN: optionalNonEmptyString,
    RESEND_API_KEY: optionalNonEmptyString,
    EMAIL_FROM: optionalEmail,
  })
  .superRefine((data, ctx) => {
    const hasClientId = Boolean(data.GITHUB_CLIENT_ID);
    const hasClientSecret = Boolean(data.GITHUB_CLIENT_SECRET);
    if (hasClientId !== hasClientSecret) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [hasClientId ? "GITHUB_CLIENT_SECRET" : "GITHUB_CLIENT_ID"],
        message: "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must both be set when configuring GitHub OAuth.",
      });
    }

    const hasRedisUrl = Boolean(data.UPSTASH_REDIS_REST_URL);
    const hasRedisToken = Boolean(data.UPSTASH_REDIS_REST_TOKEN);
    if (hasRedisUrl !== hasRedisToken) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [hasRedisUrl ? "UPSTASH_REDIS_REST_TOKEN" : "UPSTASH_REDIS_REST_URL"],
        message: "UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must both be set together.",
      });
    }
  });

export type ServerEnv = z.infer<typeof schema>;

const buildFallback = {
  BETTER_AUTH_SECRET: "build-only-secret-that-is-never-used-123",
  BETTER_AUTH_URL: "http://localhost:3000",
  DATABASE_URL: "postgresql://build:build@localhost:5432/build",
  DIRECT_URL: "postgresql://build:build@localhost:5432/build",
  COLLEGE_EMAIL_DOMAIN: "i2it.ac.in",
  DEMO_LOGIN_ENABLED: "false",
};

export const getServerEnv = (): ServerEnv =>
  schema.parse(
    process.env.NEXT_PHASE === "phase-production-build"
      ? { ...process.env, ...buildFallback }
      : process.env
  );

export const getReadiness = () => schema.safeParse(process.env);
