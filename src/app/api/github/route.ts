import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { UnauthorizedError, handleApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

async function resolveGitHubLogin(accountId: string, accessToken: string | null): Promise<string> {
  if (!accessToken) {
    return accountId;
  }

  try {
    const response = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "BuildLab-I2IT",
      },
    });
    if (!response.ok) {
      return accountId;
    }
    const data = (await response.json()) as { login?: string };
    return data.login || accountId;
  } catch {
    return accountId;
  }
}

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      throw new UnauthorizedError("Sign in required.");
    }

    const [account, contributionsCount] = await Promise.all([
      prisma.account.findFirst({
        where: { userId, providerId: "github" },
        select: { accountId: true, accessToken: true },
      }),
      prisma.verifiedContribution.count({ where: { userId } }),
    ]);

    if (!account) {
      return NextResponse.json({
        connected: false,
        accountId: null,
        username: null,
        contributionsCount,
      });
    }

    const username = await resolveGitHubLogin(account.accountId, account.accessToken);

    return NextResponse.json({
      connected: true,
      accountId: account.accountId,
      username,
      contributionsCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      throw new UnauthorizedError("Sign in required.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.account.deleteMany({
        where: { userId, providerId: "github" },
      });

      await tx.auditEvent.create({
        data: {
          actorId: userId,
          action: "github.account_unlinked",
          target: "github",
        },
      });
    });

    return NextResponse.json({ disconnected: true });
  } catch (error) {
    return handleApiError(error);
  }
}
