import assert from "node:assert/strict";
import crypto from "node:crypto";
import { afterEach, describe, it } from "node:test";
import { POST } from "../../src/app/api/github/webhooks/route";

const ORIGINAL_ENV = { ...process.env };

function signPayload(body: string, secret: string): string {
  return (
    "sha256=" +
    crypto.createHmac("sha256", secret).update(body, "utf8").digest("hex")
  );
}

describe("github webhook security", () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("fails closed with 500 when GITHUB_WEBHOOK_SECRET is missing", async () => {
    process.env.GITHUB_WEBHOOK_SECRET = "";
    const req = new Request("http://localhost:3000/api/github/webhooks", {
      method: "POST",
      body: "{}",
    });
    const res = await POST(req);
    assert.equal(res.status, 500);
  });

  it("returns 401 when signature is missing, malformed, or tampered", async () => {
    const secret = "webhook-test-secret-12345";
    process.env.GITHUB_WEBHOOK_SECRET = secret;

    const body = JSON.stringify({ zen: "Keep it logically awesome." });
    const validSig = signPayload(body, secret);

    const missingSigReq = new Request("http://localhost:3000/api/github/webhooks", {
      method: "POST",
      headers: { "x-github-delivery": "delivery-1", "x-github-event": "ping" },
      body,
    });
    assert.equal((await POST(missingSigReq)).status, 401);

    const badPrefixReq = new Request("http://localhost:3000/api/github/webhooks", {
      method: "POST",
      headers: {
        "x-github-delivery": "delivery-1",
        "x-github-event": "ping",
        "x-hub-signature-256": "sha1=" + "0".repeat(40),
      },
      body,
    });
    assert.equal((await POST(badPrefixReq)).status, 401);

    const tamperedBodyReq = new Request("http://localhost:3000/api/github/webhooks", {
      method: "POST",
      headers: {
        "x-github-delivery": "delivery-1",
        "x-github-event": "ping",
        "x-hub-signature-256": validSig,
      },
      body: body + " ",
    });
    assert.equal((await POST(tamperedBodyReq)).status, 401);
  });

  it("accepts a valid HMAC signature on raw body and enforces x-github-delivery before DB writes", async () => {
    const secret = "webhook-test-secret-12345";
    process.env.GITHUB_WEBHOOK_SECRET = secret;
    const body = JSON.stringify({ zen: "Keep it logically awesome." });

    const req = new Request("http://localhost:3000/api/github/webhooks", {
      method: "POST",
      headers: {
        "x-github-event": "ping",
        "x-hub-signature-256": signPayload(body, secret),
      },
      body,
    });

    const res = await POST(req);
    assert.equal(res.status, 400);
    const json = (await res.json()) as { message: string };
    assert.match(json.message, /x-github-delivery/i);
  });
});
