import crypto from "node:crypto";

/**
 * Verifies GitHub webhook HMAC-SHA256 signatures using constant-time comparison.
 * Fails closed in production when GITHUB_WEBHOOK_SECRET is missing.
 */
export function verifyGitHubWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret?: string,
  nodeEnv: string | undefined = process.env.NODE_ENV
): boolean {
  if (!secret) {
    return nodeEnv !== "production";
  }
  if (!signatureHeader) {
    return false;
  }

  const parts = signatureHeader.split("=");
  if (parts.length !== 2 || parts[0] !== "sha256") {
    return false;
  }

  const expectedSignature = parts[1];
  const computedSignature = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");

  try {
    const expectedBuf = Buffer.from(expectedSignature, "hex");
    const computedBuf = Buffer.from(computedSignature, "hex");
    if (expectedBuf.length !== computedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, computedBuf);
  } catch {
    return false;
  }
}
