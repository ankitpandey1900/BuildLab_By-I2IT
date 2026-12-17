import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { ConflictError, UnauthorizedError, BadRequestError, handleApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { assertRateLimitAsync } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const MANUAL_LINK_DISABLED_MESSAGE =
  "Direct username linking is disabled. Connect via GitHub OAuth.";

interface GitHubUserResponse {
  id: number;
  login: string;
}

export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      throw new UnauthorizedError("Sign in required.");
    }

    await assertRateLimitAsync(
      `github-link:${session.user.id}`,
      10,
      60 * 1000,
      "Too many GitHub link attempts. Please wait before retrying."
    );

    const body = await request.json().catch(() => null);
    if (
      body &&
      typeof body === "object" &&
      "githubUsername" in body &&
      body.githubUsername !== undefined
    ) {
      throw new BadRequestError(MANUAL_LINK_DISABLED_MESSAGE);
    }

    const oauthAccount = await prisma.account.findFirst({
      where: {
        userId: session.user.id,
        providerId: "github",
        accessToken: { not: null },
      },
      select: {
        id: true,
        accountId: true,
        accessToken: true,
      },
    });

    if (!oauthAccount?.accessToken) {
      throw new BadRequestError(MANUAL_LINK_DISABLED_MESSAGE);
    }

    const ghResponse = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${oauthAccount.accessToken}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "BuildLab-I2IT",
      },
    });

    if (!ghResponse.ok) {
      throw new BadRequestError(
        "Unable to verify your GitHub OAuth token. Please reconnect via GitHub OAuth."
      );
    }

    const ghUser = (await ghResponse.json()) as Partial<GitHubUserResponse>;
    if (!ghUser?.id || !ghUser?.login) {
      throw new BadRequestError(
        "GitHub OAuth verification returned an incomplete profile."
      );
    }

    const providerUserId = String(ghUser.id);
    const verifiedLogin = ghUser.login;

    const existingOther = await prisma.account.findFirst({
      where: {
        providerId: "github",
        userId: { not: session.user.id },
        OR: [
          { accountId: { equals: providerUserId, mode: "insensitive" } },
          { accountId: { equals: verifiedLogin, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });

    if (existingOther) {
      throw new ConflictError(
        "This GitHub account is already connected to another student profile."
      );
    }

    await prisma.auditEvent.create({
      data: {
        actorId: session.user.id,
        action: "github.account_linked",
        target: verifiedLogin,
        metadata: {
          login: verifiedLogin,
          providerUserId,
        },
      },
    });

    return NextResponse.json({
      success: true,
      connected: true,
      githubUsername: verifiedLogin,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
