import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { BadRequestError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { assertRateLimit } from "@/lib/rate-limit";
import {
  authorizeConversationAccess,
  normalizeChatScope,
  validateMessageContext,
  verifyAuthorizedConversationScope,
} from "@/lib/services/chat-authorization.service";
import {
  ChatMessageDTO,
  readReceiptSchema,
  sendMessageSchema,
} from "@/lib/services/chat-types";

export interface SendMessageResult {
  message: ChatMessageDTO;
  conversationId: string;
  recipientId: string;
}

export interface ReadReceiptResult {
  conversationId: string;
  readerId: string;
  readAt: string;
  count: number;
  messageIds?: string[];
}

interface SingleQuerySendRow {
  mentorId: string;
  menteeId: string;
  convProjectId: string | null;
  normScope: string;
  isParticipant: boolean;
  scopeOk: boolean;
  contextOk: boolean;
  msgId: string | null;
  msgConversationId: string | null;
  msgSenderId: string | null;
  msgContent: string | null;
  msgType: string | null;
  msgProjectId: string | null;
  msgTaskId: string | null;
  msgReadAt: Date | null;
  msgCreatedAt: Date | null;
}

/**
 * Validates, authorizes (live against PostgreSQL), persists a chat message,
 * and updates Conversation.lastMessageAt in a single atomic SQL round-trip.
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
  const normalizedProjectId = projectId ?? null;
  const normalizedTaskId = taskId ?? null;

  if (!normalizedProjectId && normalizedTaskId) {
    throw new BadRequestError("projectId is required when taskId is supplied.");
  }

  const messageId = randomUUID();
  const now = new Date();

  const rows = await prisma.$queryRaw<SingleQuerySendRow[]>`
    WITH conv AS (
      SELECT
        c."id",
        c."menteeId",
        c."mentorId",
        c."projectId",
        CASE
          WHEN c."scope" IN ('MENTEE_MENTOR', 'PROJECT_MENTOR', 'PROJECT_OWNER') THEN c."scope"
          ELSE 'MENTEE_MENTOR'
        END AS "normScope"
      FROM "Conversation" c
      WHERE c."id" = ${conversationId}
      LIMIT 1
    ),
    auth_eval AS (
      SELECT
        c."id",
        c."menteeId",
        c."mentorId",
        c."projectId" AS "convProjectId",
        c."normScope",
        (c."menteeId" = ${senderId} OR c."mentorId" = ${senderId}) AS "isParticipant",
        CASE
          WHEN c."normScope" = 'PROJECT_OWNER' THEN
            c."projectId" IS NOT NULL
            AND c."mentorId" <> c."menteeId"
            AND EXISTS (
              SELECT 1
              FROM "Project" p
              INNER JOIN "ProjectMember" pm
                ON pm."projectId" = p."id" AND pm."userId" = c."menteeId"
              WHERE p."id" = c."projectId"
                AND p."archivedAt" IS NULL
                AND p."ownerId" = c."mentorId"
            )
          WHEN c."normScope" = 'PROJECT_MENTOR' THEN
            c."projectId" IS NOT NULL
            AND c."mentorId" <> c."menteeId"
            AND EXISTS (
              SELECT 1 FROM "Project" p
              WHERE p."id" = c."projectId" AND p."archivedAt" IS NULL
            )
            AND EXISTS (
              SELECT 1 FROM "ProjectTask" t1
              WHERE t1."projectId" = c."projectId"
                AND t1."mentorId" = c."mentorId"
                AND t1."status" IN ('open', 'in_progress')
            )
            AND EXISTS (
              SELECT 1 FROM "ProjectTask" t2
              WHERE t2."projectId" = c."projectId"
                AND t2."assigneeId" = c."menteeId"
            )
          ELSE
            c."mentorId" <> c."menteeId"
            AND EXISTS (
              SELECT 1
              FROM "ProjectTask" t
              INNER JOIN "Project" p ON p."id" = t."projectId"
              WHERE t."assigneeId" = c."menteeId"
                AND t."mentorId" = c."mentorId"
                AND t."status" IN ('open', 'in_progress')
                AND p."archivedAt" IS NULL
            )
        END AS "scopeOk",
        CASE
          WHEN ${normalizedProjectId}::text IS NULL AND ${normalizedTaskId}::text IS NULL THEN TRUE
          WHEN c."normScope" IN ('PROJECT_OWNER', 'PROJECT_MENTOR') THEN
            c."projectId" IS NOT NULL
            AND ${normalizedProjectId}::text = c."projectId"
            AND (
              ${normalizedTaskId}::text IS NULL
              OR EXISTS (
                SELECT 1
                FROM "ProjectTask" pt
                INNER JOIN "Project" p ON p."id" = pt."projectId"
                WHERE pt."id" = ${normalizedTaskId}::text
                  AND pt."projectId" = c."projectId"
                  AND p."archivedAt" IS NULL
                  AND (
                    c."normScope" <> 'PROJECT_MENTOR'
                    OR pt."assigneeId" = c."menteeId"
                    OR pt."mentorId" = c."mentorId"
                  )
              )
            )
          WHEN ${normalizedTaskId}::text IS NOT NULL THEN
            EXISTS (
              SELECT 1
              FROM "ProjectTask" pt
              INNER JOIN "Project" p ON p."id" = pt."projectId"
              WHERE pt."id" = ${normalizedTaskId}::text
                AND pt."projectId" = ${normalizedProjectId}::text
                AND pt."assigneeId" = c."menteeId"
                AND pt."mentorId" = c."mentorId"
                AND p."archivedAt" IS NULL
            )
          ELSE
            EXISTS (
              SELECT 1
              FROM "Project" p
              WHERE p."id" = ${normalizedProjectId}::text
                AND p."archivedAt" IS NULL
                AND (
                  EXISTS (
                    SELECT 1 FROM "ProjectTask" pt
                    WHERE pt."projectId" = p."id"
                      AND pt."assigneeId" = c."menteeId"
                      AND pt."mentorId" = c."mentorId"
                      AND pt."status" IN ('open', 'in_progress')
                  )
                  OR (
                    (
                      p."ownerId" = c."menteeId"
                      OR EXISTS (
                        SELECT 1 FROM "ProjectMember" pm1
                        WHERE pm1."projectId" = p."id" AND pm1."userId" = c."menteeId"
                      )
                    )
                    AND (
                      p."ownerId" = c."mentorId"
                      OR EXISTS (
                        SELECT 1 FROM "ProjectMember" pm2
                        WHERE pm2."projectId" = p."id" AND pm2."userId" = c."mentorId"
                      )
                    )
                  )
                )
            )
        END AS "contextOk"
      FROM conv c
    ),
    ins AS (
      INSERT INTO "ChatMessage" (
        "id", "conversationId", "senderId", "content", "type",
        "projectId", "taskId", "createdAt", "updatedAt"
      )
      SELECT
        ${messageId},
        ae."id",
        ${senderId},
        ${content},
        ${type},
        ${normalizedProjectId}::text,
        ${normalizedTaskId}::text,
        ${now},
        ${now}
      FROM auth_eval ae
      WHERE ae."isParticipant" AND ae."scopeOk" AND ae."contextOk"
      RETURNING
        "id",
        "conversationId",
        "senderId",
        "content",
        "type",
        "projectId",
        "taskId",
        "readAt",
        "createdAt"
    ),
    upd AS (
      UPDATE "Conversation" c
      SET "lastMessageAt" = ${now}, "updatedAt" = ${now}
      FROM ins
      WHERE c."id" = ins."conversationId"
    )
    SELECT
      ae."mentorId" AS "mentorId",
      ae."menteeId" AS "menteeId",
      ae."convProjectId" AS "convProjectId",
      ae."normScope" AS "normScope",
      ae."isParticipant" AS "isParticipant",
      ae."scopeOk" AS "scopeOk",
      ae."contextOk" AS "contextOk",
      ins."id" AS "msgId",
      ins."conversationId" AS "msgConversationId",
      ins."senderId" AS "msgSenderId",
      ins."content" AS "msgContent",
      ins."type" AS "msgType",
      ins."projectId" AS "msgProjectId",
      ins."taskId" AS "msgTaskId",
      ins."readAt" AS "msgReadAt",
      ins."createdAt" AS "msgCreatedAt"
    FROM auth_eval ae
    LEFT JOIN ins ON TRUE
  `;

  const row = rows[0];
  if (!row) {
    throw new NotFoundError("Conversation not found.");
  }

  if (!row.isParticipant) {
    throw new ForbiddenError("You are not authorized to access this conversation.");
  }

  const scope = normalizeChatScope(row.normScope);
  if (!row.scopeOk) {
    await verifyAuthorizedConversationScope({
      menteeId: row.menteeId,
      mentorId: row.mentorId,
      projectId: row.convProjectId,
      scope,
    });
    throw new ForbiddenError("Chat is unavailable for this conversation.");
  }

  if (!row.contextOk) {
    await validateMessageContext(normalizedProjectId, normalizedTaskId, {
      menteeId: row.menteeId,
      mentorId: row.mentorId,
      projectId: row.convProjectId,
      scope,
    });
    throw new ForbiddenError("Invalid message context for this conversation.");
  }

  if (!row.msgId || !row.msgCreatedAt) {
    throw new ForbiddenError("Unable to send message.");
  }

  const recipientId =
    senderId === row.mentorId ? row.menteeId : row.mentorId;

  return {
    conversationId,
    recipientId,
    message: {
      id: row.msgId,
      conversationId: row.msgConversationId ?? conversationId,
      senderId: row.msgSenderId ?? senderId,
      content: row.msgContent ?? content,
      type: row.msgType ?? type,
      projectId: row.msgProjectId,
      taskId: row.msgTaskId,
      readAt: row.msgReadAt ? row.msgReadAt.toISOString() : null,
      createdAt: row.msgCreatedAt.toISOString(),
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
