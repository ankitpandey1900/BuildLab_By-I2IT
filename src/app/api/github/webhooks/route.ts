import { NextResponse } from "next/server";
import crypto from "crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!secret || !signatureHeader) {
    return false;
  }

  const parts = signatureHeader.split("=");
  if (parts.length !== 2 || parts[0] !== "sha256") {
    return false;
  }

  const providedHex = parts[1];
  if (!/^[0-9a-fA-F]{64}$/.test(providedHex)) {
    return false;
  }

  const computedDigest = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest();
  const providedDigest = Buffer.from(providedHex, "hex");

  if (providedDigest.length !== computedDigest.length) {
    return false;
  }

  return crypto.timingSafeEqual(providedDigest, computedDigest);
}

async function findStudentByGitHubOrEmail(
  githubUsername?: string | null,
  email?: string | null,
  githubUserId?: number | string | null
) {
  const identifiers = [
    githubUserId !== undefined && githubUserId !== null ? String(githubUserId) : null,
    githubUsername || null,
  ].filter((v): v is string => Boolean(v));

  if (identifiers.length > 0) {
    const account = await prisma.account.findFirst({
      where: {
        providerId: "github",
        OR: identifiers.map((id) => ({
          accountId: { equals: id, mode: "insensitive" as const },
        })),
      },
      include: { user: true },
    });
    if (account?.user) return account.user;
  }

  if (email) {
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
    });
    if (user) return user;
  }

  return null;
}

async function findProjectByRepo(repoFullName?: string | null, repoHtmlUrl?: string | null) {
  if (!repoFullName && !repoHtmlUrl) return null;

  const repoName = repoFullName ? repoFullName.split("/").pop() : "";
  const orConditions: Prisma.ProjectWhereInput[] = [];
  if (repoHtmlUrl) {
    orConditions.push({ repositoryUrl: { equals: repoHtmlUrl, mode: "insensitive" } });
  }
  if (repoFullName) {
    orConditions.push({ repositoryUrl: { contains: repoFullName, mode: "insensitive" } });
  }
  if (repoName) {
    orConditions.push({ repositoryUrl: { contains: repoName, mode: "insensitive" } });
  }

  return prisma.project.findFirst({
    where: {
      OR: orConditions,
    },
  });
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

export async function POST(request: Request) {
  // 1. Fail closed if webhook secret is missing
  const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json(
      { message: "GitHub webhook secret is not configured." },
      { status: 500 }
    );
  }

  // 2. Read raw body before any JSON parsing & verify HMAC-SHA256 signature
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json({ message: "Invalid webhook signature." }, { status: 401 });
  }

  const deliveryId = request.headers.get("x-github-delivery")?.trim();
  if (!deliveryId) {
    return NextResponse.json({ message: "Missing x-github-delivery header." }, { status: 400 });
  }

  const event = request.headers.get("x-github-event") || "unknown";

  // 3. Deduplicate WebhookDelivery atomically before attributing contributions
  const existingDelivery = await prisma.webhookDelivery.findUnique({
    where: { id: deliveryId },
  });

  if (existingDelivery) {
    return NextResponse.json({
      message: "Webhook event already processed.",
      deliveryId,
      status: "duplicate",
    });
  }

  try {
    await prisma.webhookDelivery.create({
      data: {
        id: deliveryId,
        event,
        status: "received",
      },
    });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return NextResponse.json({
        message: "Webhook event already processed.",
        deliveryId,
        status: "duplicate",
      });
    }
    throw err;
  }

  let payload: Record<string, any>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    await prisma.webhookDelivery.update({
      where: { id: deliveryId },
      data: { status: "error", error: "Invalid JSON payload" },
    });
    return NextResponse.json({ message: "Invalid JSON payload." }, { status: 400 });
  }

  let contributionsRecorded = 0;

  try {
    if (event === "ping") {
      await prisma.webhookDelivery.update({
        where: { id: deliveryId },
        data: { status: "processed", processedAt: new Date() },
      });
      return NextResponse.json({ message: "pong", zen: payload.zen, deliveryId });
    }

    const repoFullName = payload.repository?.full_name || "campus-repo";
    const repoUrl = payload.repository?.html_url;
    const project = await findProjectByRepo(repoFullName, repoUrl);

    if (event === "push") {
      const commits = Array.isArray(payload.commits) ? payload.commits : [];
      for (const commit of commits) {
        const authorUsername = commit.author?.username || payload.sender?.login;
        const authorEmail = commit.author?.email;
        const senderId =
          !commit.author?.username || commit.author.username === payload.sender?.login
            ? payload.sender?.id
            : null;
        const user = await findStudentByGitHubOrEmail(authorUsername, authorEmail, senderId);

        if (user) {
          const sha = commit.id || commit.sha;
          const title = (commit.message || "Commit to repository").split("\n")[0].slice(0, 150);

          const existingContrib = await prisma.verifiedContribution.findFirst({
            where: {
              userId: user.id,
              type: "commit_pushed",
              sha: sha ?? undefined,
            },
          });

          if (!existingContrib) {
            await prisma.verifiedContribution.create({
              data: {
                userId: user.id,
                projectId: project?.id,
                type: "commit_pushed",
                title,
                repo: repoFullName,
                source: "github_webhook",
                verifiedByGitHub: true,
                externalUrl: commit.url || (repoUrl ? `${repoUrl}/commit/${sha}` : undefined),
                sha,
                deliveryId,
                details: `Branch: ${payload.ref ? payload.ref.replace("refs/heads/", "") : "main"}`,
              },
            });
            contributionsRecorded++;
          }
        }
      }
    } else if (event === "pull_request") {
      const action = payload.action;
      const isMerged = Boolean(payload.pull_request?.merged);

      if (action === "closed" && isMerged) {
        const pr = payload.pull_request;
        const authorUsername = pr.user?.login;
        const authorId = pr.user?.id;
        const user = await findStudentByGitHubOrEmail(authorUsername, null, authorId);

        if (user) {
          const title = `PR #${pr.number}: ${pr.title || "Merged Pull Request"}`.slice(0, 150);
          const sha = pr.merge_commit_sha || pr.head?.sha;
          const externalUrl = pr.html_url;

          const existingContrib = await prisma.verifiedContribution.findFirst({
            where: {
              userId: user.id,
              type: "pr_merged",
              externalUrl,
            },
          });

          if (!existingContrib) {
            await prisma.verifiedContribution.create({
              data: {
                userId: user.id,
                projectId: project?.id,
                type: "pr_merged",
                title,
                repo: repoFullName,
                source: "github_webhook",
                verifiedByGitHub: true,
                externalUrl,
                sha,
                deliveryId,
                details: `Additions: +${pr.additions ?? 0}, Deletions: -${pr.deletions ?? 0}`,
              },
            });
            contributionsRecorded++;

            await prisma.notification.create({
              data: {
                userId: user.id,
                type: "verified_contribution",
                title: "Pull request merged & verified!",
                body: `Your PR #${pr.number} in ${repoFullName} was verified and added to your campus contribution ledger.`,
                href: "/dashboard",
              },
            });
          }
        }
      }
    } else if (event === "issues") {
      const action = payload.action;
      if (action === "closed") {
        const issue = payload.issue;
        const closerUsername = payload.sender?.login || issue.user?.login;
        const closerId = payload.sender?.id || issue.user?.id;
        const user = await findStudentByGitHubOrEmail(closerUsername, null, closerId);

        if (user) {
          const title = `Issue #${issue.number}: ${issue.title || "Resolved Issue"}`.slice(0, 150);
          const externalUrl = issue.html_url;

          const existingContrib = await prisma.verifiedContribution.findFirst({
            where: {
              userId: user.id,
              type: "issue_resolved",
              externalUrl,
            },
          });

          if (!existingContrib) {
            await prisma.verifiedContribution.create({
              data: {
                userId: user.id,
                projectId: project?.id,
                type: "issue_resolved",
                title,
                repo: repoFullName,
                source: "github_webhook",
                verifiedByGitHub: true,
                externalUrl,
                deliveryId,
                details: `Closed issue with ${issue.comments ?? 0} comments`,
              },
            });
            contributionsRecorded++;
          }
        }
      }
    } else if (event === "pull_request_review") {
      const action = payload.action;
      if (action === "submitted") {
        const review = payload.review;
        const reviewerUsername = review.user?.login;
        const reviewerId = review.user?.id;
        const user = await findStudentByGitHubOrEmail(reviewerUsername, null, reviewerId);

        if (user) {
          const pr = payload.pull_request;
          const title = `Code review on PR #${pr.number}: ${pr.title || "Pull Request"}`.slice(0, 150);
          const externalUrl = review.html_url || pr.html_url;

          const existingContrib = await prisma.verifiedContribution.findFirst({
            where: {
              userId: user.id,
              type: "code_review",
              externalUrl,
            },
          });

          if (!existingContrib) {
            await prisma.verifiedContribution.create({
              data: {
                userId: user.id,
                projectId: project?.id,
                type: "code_review",
                title,
                repo: repoFullName,
                source: "github_webhook",
                verifiedByGitHub: true,
                externalUrl,
                deliveryId,
                details: `State: ${review.state || "commented"}`,
              },
            });
            contributionsRecorded++;
          }
        }
      }
    }

    await prisma.webhookDelivery.update({
      where: { id: deliveryId },
      data: {
        status: "processed",
        processedAt: new Date(),
      },
    });

    await prisma.auditEvent.create({
      data: {
        action: "github.webhook_processed",
        target: event,
        metadata: {
          deliveryId,
          repo: repoFullName,
          contributionsRecorded,
        },
      },
    });

    return NextResponse.json({
      ok: true,
      deliveryId,
      event,
      contributionsRecorded,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("GitHub webhook processing error:", error);
    await prisma.webhookDelivery.update({
      where: { id: deliveryId },
      data: {
        status: "error",
        error: message,
      },
    });
    return NextResponse.json(
      { message: "Webhook processed with errors.", error: message },
      { status: 500 }
    );
  }
}
