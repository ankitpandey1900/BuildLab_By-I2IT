import { prisma } from "@/lib/prisma";
import { BadRequestError } from "@/lib/errors";
import { assertRateLimit } from "@/lib/rate-limit";
import {
  authorizeConversationAccess,
  validateMessageContext,
} from "@/lib/services/chat-authorization.service";
import {
  ChatMessageDTO,
  readReceiptSchema,
  sendMessageSchema,
} from "@/lib/services/chat-types";

export interface SendMessageResult {
  message: ChatMessageDTO;
  conversationId: string;
}

export interface ReadReceiptResult {
  conversationId: string;
  readerId: string;
  readAt: string;
  count: number;
  messageIds?: string[];
}

/**
 * Validates, authorizes, persists a chat message inside a DB transaction, and
 * updates the parent conversation's lastMessageAt timestamp.
 */
export async function sendChatMessage(
  senderId: string,
  rawPayload: unknown
): Promise<SendMessageResult> {
  const parsed = sendMessageSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message || "Invalid chat message payload."
    );
  }

  assertRateLimit(
    `chat:send:${senderId}`,
    30,
    60 * 1000,
    "Message rate limit exceeded. Please wait a moment before sending more messages."
  );

  const { conversationId, content, type, projectId, taskId } = parsed.data;

  const conversation = await authorizeConversationAccess(conversationId, senderId);
  const context = await validateMessageContext(
    projectId,
    taskId,
    conversation.menteeId,
    conversation.mentorId
  );

  const savedMessage = await prisma.$transaction(async (tx) => {
    const created = await tx.chatMessage.create({
      data: {
        conversationId,
        senderId,
        content,
        type,
        projectId: context.projectId,
        taskId: context.taskId,
      },
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        content: true,
        type: true,
        projectId: true,
        taskId: true,
        readAt: true,
        createdAt: true,
      },
    });

    await tx.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: created.createdAt },
      select: { id: true },
    });

    return created;
  });

  return {
    conversationId,
    message: {
      id: savedMessage.id,
      conversationId: savedMessage.conversationId,
      senderId: savedMessage.senderId,
      content: savedMessage.content,
      type: savedMessage.type,
      projectId: savedMessage.projectId,
      taskId: savedMessage.taskId,
      readAt: savedMessage.readAt ? savedMessage.readAt.toISOString() : null,
      createdAt: savedMessage.createdAt.toISOString(),
    },
  };
}

/**
 * Marks unread peer messages in an authorized conversation as read.
 */
export async function markConversationMessagesRead(
  readerId: string,
  rawPayload: unknown
): Promise<ReadReceiptResult> {
  const parsed = readReceiptSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message || "Invalid read receipt payload."
    );
  }

  const { conversationId, messageIds } = parsed.data;
  await authorizeConversationAccess(conversationId, readerId);

  const now = new Date();
  const result = await prisma.chatMessage.updateMany({
    where: {
      conversationId,
      senderId: { not: readerId },
      readAt: null,
      deletedAt: null,
      ...(messageIds && messageIds.length > 0 ? { id: { in: messageIds } } : {}),
    },
    data: {
      readAt: now,
    },
  });

  return {
    conversationId,
    readerId,
    readAt: now.toISOString(),
    count: result.count,
    ...(messageIds && messageIds.length > 0 ? { messageIds } : {}),
  };
}
