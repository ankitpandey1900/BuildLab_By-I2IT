import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { BadRequestError, UnauthorizedError, handleApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  id: z.string().trim().min(1).optional(),
});

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      throw new UnauthorizedError("Sign in required.");
    }

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          type: true,
          title: true,
          body: true,
          href: true,
          readAt: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({
        where: { userId, readAt: null },
      }),
    ]);

    return NextResponse.json({
      notifications,
      unreadCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const userId = session?.user?.id;
    if (!userId) {
      throw new UnauthorizedError("Sign in required.");
    }

    const rawBody = await request.text();
    let body: unknown = {};
    if (rawBody.trim().length > 0) {
      try {
        body = JSON.parse(rawBody);
      } catch {
        throw new BadRequestError("Invalid JSON body.");
      }
    }

    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || "Invalid notification update payload."
      );
    }

    const targetId = parsed.data.id;
    const now = new Date();

    await prisma.notification.updateMany({
      where: {
        userId,
        readAt: null,
        ...(targetId ? { id: targetId } : {}),
      },
      data: { readAt: now },
    });

    const unreadCount = await prisma.notification.count({
      where: { userId, readAt: null },
    });

    return NextResponse.json({
      read: true,
      unreadCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
