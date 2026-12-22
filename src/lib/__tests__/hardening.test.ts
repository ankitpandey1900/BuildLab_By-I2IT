import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import {
  canChangeUserRole,
  canReviewSupport,
  canVerifyStudents,
} from "../permissions";
import { checkRateLimit } from "../rate-limit";
import { verifyGitHubWebhookSignature } from "../webhook-signature";
import { mapProjectRecord } from "../project-mapper";
import { buildCampusActivityMetrics } from "../campus-activity-metrics";

describe("GitHub webhook signature verification", () => {
  const payload = JSON.stringify({ action: "closed", pull_request: { merged: true } });
  const secret = "i2it-test-webhook-secret";

  it("accepts a valid SHA-256 HMAC signature", () => {
    const digest = crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex");
    assert.equal(
      verifyGitHubWebhookSignature(payload, `sha256=${digest}`, secret, "production"),
      true
    );
  });

  it("rejects mismatched or malformed signatures", () => {
    assert.equal(verifyGitHubWebhookSignature(payload, "sha256=deadbeef", secret, "production"), false);
    assert.equal(verifyGitHubWebhookSignature(payload, null, secret, "production"), false);
  });

  it("fails closed in production when secret is missing, but allows dev testing", () => {
    assert.equal(verifyGitHubWebhookSignature(payload, null, undefined, "production"), false);
    assert.equal(verifyGitHubWebhookSignature(payload, null, undefined, "development"), true);
  });
});

describe("Shared mapProjectRecord", () => {
  it("normalizes project tasks, roles, safe handle, and avoids double-counting owner membership", () => {
    const mapped = mapProjectRecord(
      {
        id: "proj_1",
        name: "Lab Scheduler",
        slug: "lab-scheduler",
        summary: "Reserve embedded benches cleanly.",
        problemStatement: "Need queue tracking.",
        track: "community_supported",
        maturity: "active",
        visibility: "college",
        skills: JSON.stringify(["TypeScript", "Next.js"]),
        teamNeeds: JSON.stringify(["Frontend Contributor", "IoT Lead"]),
        archivedAt: null,
        status: "active",
        createdAt: new Date("2026-10-01T10:00:00Z"),
        updatedAt: new Date("2026-10-15T12:00:00Z"),
        owner: {
          id: "usr_1",
          name: "Aarav Sharma",
          image: null,
          branchYear: "CE '26",
          emailVerified: true,
        },
        members: [
          { id: "m1", userId: "usr_1", role: "owner", user: { id: "usr_1", name: "Aarav Sharma" } },
          { id: "m2", userId: "usr_2", role: "contributor", user: { id: "usr_2", name: "Rohan" } },
        ],
        tasks: [
          {
            id: "t1",
            title: "Fix CSRF header",
            description: "Align token header",
            difficulty: "beginner",
            status: "open",
            role: "Frontend Contributor",
            suggestedFiles: JSON.stringify(["src/api/reserve.ts"]),
          },
        ],
        _count: { members: 2, verifiedContributions: 4 },
      },
      { isoLastActivity: true, safeOwnerHandle: true }
    );

    assert.equal(mapped.owner.username, "aarav.sharma");
    assert.equal(mapped.collaboratorsCount, 2);
    assert.equal(mapped.verifiedCommitsCount, 4);
    assert.equal(mapped.openRoles.length, 2);
    assert.equal(mapped.openRoles[0].problems?.length, 1);
    assert.equal(mapped.lastActivity, "2026-10-15T12:00:00.000Z");
  });
});

describe("Campus activity heatmap & telemetry builder", () => {
  it("computes a 14×4 matrix and 10 normalized weekly bars from dated contributions", () => {
    const now = new Date("2026-12-22T12:00:00Z");
    const projects = [
      mapProjectRecord(
        {
          id: "p1",
          name: "Repo One",
          slug: "repo-one",
          summary: "Summary",
          problemStatement: "Problem",
          track: "independent",
          maturity: "active",
          visibility: "public",
          skills: "[]",
          teamNeeds: JSON.stringify(["Backend"]),
          createdAt: new Date("2026-09-01T00:00:00Z"),
          updatedAt: now,
          owner: { id: "u1", name: "Priya Patel", emailVerified: true },
          members: [],
          tasks: [{ id: "t1", title: "Add API tests", description: "", difficulty: "beginner", status: "open" }],
          _count: { members: 0, verifiedContributions: 2 },
        },
        { isoLastActivity: true, safeOwnerHandle: true }
      ),
    ];

    const contributions = [
      {
        id: "c1",
        projectId: "p1",
        type: "pr_merged",
        title: "PR #12 merged",
        repo: "college-dev/repo-one",
        verifiedByGitHub: true,
        source: "github_webhook",
        sha: "99b2c3d",
        details: null,
        externalUrl: null,
        createdAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        user: { name: "Priya Patel" },
        project: { name: "Repo One", slug: "repo-one" },
      },
    ];

    const snapshot = buildCampusActivityMetrics({
      projects,
      rawContributions: contributions,
      verifiedCount: 1,
      totalEventsCount: 1,
      now,
    });

    assert.equal(snapshot.heatmapWeeks.length, 14);
    assert.equal(snapshot.heatmapWeeks[0].length, 4);
    assert.equal(snapshot.weeklyBars.length, 10);
    assert.equal(snapshot.weeklyBars[9], 94);
    assert.equal(snapshot.recentEvents[0].contributorHandle, "priya.patel");
    assert.equal(snapshot.stats.repoCount, 1);
    assert.equal(snapshot.stats.openRoleCount, 1);
  });
});

describe("Permissions & sliding-window rate limiter", () => {
  it("enforces admin/verifier boundaries cleanly", () => {
    assert.equal(canVerifyStudents("student"), false);
    assert.equal(canVerifyStudents("faculty"), true);
    assert.equal(canChangeUserRole("moderator"), false);
    assert.equal(canChangeUserRole("ADMIN"), true);
    assert.equal(canReviewSupport("reviewer"), true);
  });

  it("blocks calls once the sliding window limit is reached", () => {
    const key = `test-limit-${Date.now()}`;
    assert.equal(checkRateLimit(key, 2, 10_000).success, true);
    assert.equal(checkRateLimit(key, 2, 10_000).success, true);
    const third = checkRateLimit(key, 2, 10_000);
    assert.equal(third.success, false);
    assert.equal(third.remaining, 0);
  });
});
