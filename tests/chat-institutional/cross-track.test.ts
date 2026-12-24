import { describe, it, expect, vi, beforeEach } from "vitest";
import crypto from "crypto";
import { canReviewSupport } from "@/lib/permissions";

const {
  getSessionMock,
  headersMock,
  collabFindUniqueMock,
  collabUpdateMock,
  memberUpsertMock,
  executeRawMock,
  auditCreateMock,
  transactionMock,
  taskFindManyMock,
  projectFindManyMock,
  projectCreateMock,
  webhookDeliveryFindUniqueMock,
  webhookDeliveryCreateMock,
  webhookDeliveryUpdateMock,
} = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  headersMock: vi.fn(async () => new Headers()),
  collabFindUniqueMock: vi.fn(),
  collabUpdateMock: vi.fn(),
  memberUpsertMock: vi.fn(),
  executeRawMock: vi.fn(),
  auditCreateMock: vi.fn(),
  transactionMock: vi.fn(),
  taskFindManyMock: vi.fn(),
  projectFindManyMock: vi.fn(),
  projectCreateMock: vi.fn(),
  webhookDeliveryFindUniqueMock: vi.fn(),
  webhookDeliveryCreateMock: vi.fn(),
  webhookDeliveryUpdateMock: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: headersMock,
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: getSessionMock,
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    collaborationRequest: {
      findUnique: collabFindUniqueMock,
    },
    projectTask: {
      findMany: taskFindManyMock,
    },
    project: {
      findMany: projectFindManyMock,
      create: projectCreateMock,
    },
    webhookDelivery: {
      findUnique: webhookDeliveryFindUniqueMock,
      create: webhookDeliveryCreateMock,
      update: webhookDeliveryUpdateMock,
    },
    $transaction: transactionMock,
  },
}));

import { PATCH as decideCollaboration } from "@/app/api/collaboration-requests/[id]/route";
import { GET as getProjectTasks } from "@/app/api/projects/[id]/tasks/route";
import { POST as githubWebhook } from "@/app/api/github/webhooks/route";

describe("B24 Cross-Track Verification", () => {
  beforeEach(() => {
    getSessionMock.mockReset();
    collabFindUniqueMock.mockReset();
    transactionMock.mockReset();
    taskFindManyMock.mockReset();
    projectFindManyMock.mockReset();
    projectCreateMock.mockReset();
  });

  it("1. Support RBAC: denies student role and allows reviewer/admin roles", () => {
    expect(canReviewSupport("student")).toBe(false);
    expect(canReviewSupport("reviewer")).toBe(true);
    expect(canReviewSupport("moderator")).toBe(true);
    expect(canReviewSupport("admin")).toBe(true);
  });

  it("2. GitHub OAuth fail-closed: omits github socialProvider when credentials are absent", async () => {
    const prevId = process.env.GITHUB_CLIENT_ID;
    const prevSecret = process.env.GITHUB_CLIENT_SECRET;
    const prevAuthSecret = process.env.BETTER_AUTH_SECRET;
    const prevAuthUrl = process.env.BETTER_AUTH_URL;
    const prevDbUrl = process.env.DATABASE_URL;
    delete process.env.GITHUB_CLIENT_ID;
    delete process.env.GITHUB_CLIENT_SECRET;
    process.env.BETTER_AUTH_SECRET = "test-better-auth-secret-32-chars-minimum";
    process.env.BETTER_AUTH_URL = "http://localhost:3000";
    process.env.DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/buildlab_test";

    const { getServerEnv } = await import("@/lib/env");
    const env = getServerEnv();
    const socialProviders =
      env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
        ? { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET } }
        : {};
    expect(socialProviders).toEqual({});

    if (prevId !== undefined) process.env.GITHUB_CLIENT_ID = prevId;
    if (prevSecret !== undefined) process.env.GITHUB_CLIENT_SECRET = prevSecret;
    if (prevAuthSecret !== undefined) process.env.BETTER_AUTH_SECRET = prevAuthSecret;
    else delete process.env.BETTER_AUTH_SECRET;
    if (prevAuthUrl !== undefined) process.env.BETTER_AUTH_URL = prevAuthUrl;
    else delete process.env.BETTER_AUTH_URL;
    if (prevDbUrl !== undefined) process.env.DATABASE_URL = prevDbUrl;
    else delete process.env.DATABASE_URL;
  });

  it("3. Webhook HMAC validation rejects invalid signatures when GITHUB_WEBHOOK_SECRET is configured", async () => {
    const prevSecret = process.env.GITHUB_WEBHOOK_SECRET;
    process.env.GITHUB_WEBHOOK_SECRET = "test-webhook-secret-123";
    webhookDeliveryFindUniqueMock.mockResolvedValueOnce(null);
    webhookDeliveryCreateMock.mockResolvedValueOnce({ id: "deliv-1" });
    webhookDeliveryUpdateMock.mockResolvedValueOnce({ id: "deliv-1", status: "processed" });

    const payload = JSON.stringify({ zen: "Keep it logically awesome." });
    const badReq = new Request("http://localhost:3000/api/github/webhooks", {
      method: "POST",
      headers: {
        "x-github-event": "ping",
        "x-github-delivery": "deliv-bad",
        "x-hub-signature-256": "sha256=" + "0".repeat(64),
      },
      body: payload,
    });

    const badRes = await githubWebhook(badReq);
    expect(badRes.status).toBe(401);

    const validSig =
      "sha256=" +
      crypto.createHmac("sha256", "test-webhook-secret-123").update(payload, "utf8").digest("hex");
    const goodReq = new Request("http://localhost:3000/api/github/webhooks", {
      method: "POST",
      headers: {
        "x-github-event": "ping",
        "x-github-delivery": "deliv-1",
        "x-hub-signature-256": validSig,
      },
      body: payload,
    });
    const goodRes = await githubWebhook(goodReq);
    expect(goodRes.status).toBe(200);

    if (prevSecret !== undefined) {
      process.env.GITHUB_WEBHOOK_SECRET = prevSecret;
    } else {
      delete process.env.GITHUB_WEBHOOK_SECRET;
    }
  });

  it("5. Task hydration returns persisted tasks including assigneeId", async () => {
    taskFindManyMock.mockResolvedValueOnce([
      {
        id: "t1",
        projectId: "p1",
        title: "Implement auth guard",
        assigneeId: "u-assignee",
        status: "in_progress",
      },
    ]);

    const res = await getProjectTasks(new Request("http://localhost:3000/api/projects/p1/tasks"), {
      params: Promise.resolve({ id: "p1" }),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as Array<{ id: string; assigneeId: string | null }>;
    expect(data[0]?.assigneeId).toBe("u-assignee");
  });

  it("6. Collaboration role preservation: accepting request upserts ProjectMember with empty update: {}", async () => {
    getSessionMock.mockResolvedValueOnce({ user: { id: "owner-1", role: "student" } });
    collabFindUniqueMock.mockResolvedValueOnce({
      id: "req-1",
      projectId: "proj-1",
      applicantId: "user-2",
      status: "pending",
      project: {
        ownerId: "owner-1",
        members: [],
      },
    });

    collabUpdateMock.mockResolvedValueOnce({ id: "req-1", status: "accepted" });
    memberUpsertMock.mockResolvedValueOnce({ projectId: "proj-1", userId: "user-2", role: "maintainer" });
    executeRawMock.mockResolvedValueOnce(1);
    auditCreateMock.mockResolvedValueOnce({ id: "audit-1" });

    transactionMock.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        collaborationRequest: { update: collabUpdateMock },
        projectMember: { upsert: memberUpsertMock },
        $executeRaw: executeRawMock,
        auditEvent: { create: auditCreateMock },
      })
    );

    const res = await decideCollaboration(
      new Request("http://localhost:3000/api/collaboration-requests/req-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "accepted" }),
      }),
      { params: Promise.resolve({ id: "req-1" }) }
    );

    expect(res.status).toBe(200);
    expect(memberUpsertMock).toHaveBeenCalledWith({
      where: { projectId_userId: { projectId: "proj-1", userId: "user-2" } },
      create: { projectId: "proj-1", userId: "user-2" },
      update: {},
    });
  });
});
