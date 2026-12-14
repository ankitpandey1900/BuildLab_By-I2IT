import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { BadRequestError, UnauthorizedError, handleApiError } from "@/lib/errors";
import { getConversationMessagesPage } from "@/lib/services/chat-query.service";
import { sendChatMessage } from "@/lib/services/chat-message.service";
import { getChatSocketServer } from "@/lib/services/chat-socket.service";
import { messageHistoryQuerySchema } from "@/lib/services/chat-types";

export const dynamic = "force-dynamic";

async function resolveRequestHeaders(request: Request): Promise<Headers> {
  try {
    return await headers();
  } catch {
    return new Headers(request.headers);
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  try {
    const { conversationId } = await params;
    if (!conversationId?.trim()) {
      throw new BadRequestError("conversationId is required.");
    }

    const reqHeaders = await resolveRequestHeaders(request);
    const session = await auth.api.getSession({ headers: reqHeaders });

    if (!session?.user?.id) {
      throw new UnauthorizedError("Sign in required.");
    }

    const { searchParams } = new URL(request.url);
    const parsedQuery = messageHistoryQuerySchema.safeParse({
      cursor: searchParams.get("cursor") || undefined,
      limit: searchParams.get("limit") || undefined,
    });

    if (!parsedQuery.success) {
      throw new BadRequestError(
        parsedQuery.error.issues[0]?.message || "Invalid pagination parameters."
      );
    }

    const { cursor, limit } = parsedQuery.data;
    const data = await getConversationMessagesPage(
      conversationId.trim(),
      session.user.id,
      cursor,
      limit
    );

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  try {
    const { conversationId } = await params;
    if (!conversationId?.trim()) {
      throw new BadRequestError("conversationId is required.");
    }

    const reqHeaders = await resolveRequestHeaders(request);
    const session = await auth.api.getSession({ headers: reqHeaders });

    if (!session?.user?.id) {
      throw new UnauthorizedError("Sign in required.");
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw new BadRequestError("Invalid JSON request payload.");
    }

    const result = await sendChatMessage(session.user.id, {
      ...body,
      conversationId: conversationId.trim(),
    });

    const io = getChatSocketServer();
    if (io) {
      io.to([
        `conversation:${result.conversationId}`,
        `user:${result.recipientId}`,
        `user:${session.user.id}`,
      ]).emit("message:persisted", {
        clientMessageId: result.clientMessageId,
        message: result.message,
        wasDuplicate: result.wasDuplicate,
      });
    }

    return NextResponse.json(
      {
        success: true,
        data: result.message,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
