import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { BadRequestError, UnauthorizedError, handleApiError } from "@/lib/errors";
import { resolveAndAuthorizeConversationTarget } from "@/lib/services/chat-authorization.service";
import { openOrCreateScopedConversation } from "@/lib/services/chat-conversation.service";
import { conversationOpenSchema } from "@/lib/services/chat-types";

export const dynamic = "force-dynamic";

async function resolveRequestHeaders(request: Request): Promise<Headers> {
  try {
    return await headers();
  } catch {
    return new Headers(request.headers);
  }
}

export async function POST(request: Request) {
  try {
    const reqHeaders = await resolveRequestHeaders(request);
    const session = await auth.api.getSession({ headers: reqHeaders });

    if (!session?.user?.id) {
      throw new UnauthorizedError("Sign in required.");
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new BadRequestError("Invalid JSON request payload.");
    }

    const parsed = conversationOpenSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || "Invalid conversation request."
      );
    }

    const target = await resolveAndAuthorizeConversationTarget(
      session.user.id,
      parsed.data
    );
    const conversation = await openOrCreateScopedConversation(target, {
      skipEligibilityCheck: true,
    });

    return NextResponse.json({
      success: true,
      data: {
        id: conversation.id,
        scope: conversation.scope,
        projectId: conversation.projectId,
        mentorId: conversation.mentorId,
        menteeId: conversation.menteeId,
        lastMessageAt: conversation.lastMessageAt
          ? conversation.lastMessageAt.toISOString()
          : null,
        createdAt: conversation.createdAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
