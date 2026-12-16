import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError, BadRequestError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { assertRateLimit } from "@/lib/rate-limit";
import {
  authorizeConversationAccess,
  normalizeChatScope,
  validateMessageContext,
  verifyAuthorizedConversationScope,
} from "@/lib/services/chat-authorization.service";
import {
  ChatMessageDTO,
  ChatScope,
  readReceiptSchema,
  sendMessageSchema,
} from "@/lib/services/chat-types";

const CHAT_AUTH_CACHE_TTL_MS = 20_000;
const CHAT_AUTH_CACHE_MAX_ENTRIES = 5_000;

interface CachedMessageAuth {
  recipientId: string;
  mentorId: string;
  menteeId: string;
  convProjectId: string | null;
  contextProjectId: string | null;
  scope: ChatScope;
  expiresAt: number;
}

const globalForChatAuthCache = globalThis as unknown as {
  __buildlabChatAuthCache?: Map<string, CachedMessageAuth>;
};

function getChatAuthCache(): Map<string, CachedMessageAuth> {
  if (!globalForChatAuthCache.__buildlabChatAuthCache) {
    globalForChatAuthCache.__buildlabChatAuthCache = new Map<
      string,
      CachedMessageAuth
    >();
  }
  return globalForChatAuthCache.__buildlabChatAuthCache;
}

function buildAuthCacheKey(
  conversationId: string,
  senderId: string,
  projectId: string | null,
  taskId: string | null
): string {
  return `${conversationId}:${senderId}:${projectId ?? ""}:${taskId ?? ""}`;
}

/**
 * Clears cached send-message authorization entries when task, membership,
 * handover, or project archival state changes.
 */
export function invalidateChatAuthCache(filter?: {
  projectId?: string;
  conversationId?: string;
  userId?: string;
}): void {
  const cache = getChatAuthCache();
  if (!filter || (!filter.projectId && !filter.conversationId && !filter.userId)) {
    cache.clear();
    return;
  }

  for (const [key, entry] of cache.entries()) {
    const matchesProject =
      Boolean(filter.projectId) &&
      (entry.convProjectId === filter.projectId ||
        entry.contextProjectId === filter.projectId ||
        // MENTEE_MENTOR conversations can depend on tasks in any unarchived project
        entry.scope === "MENTEE_MENTOR");
    const matchesConversation =
      Boolean(filter.conversationId) &&
      key.startsWith(`${filter.conversationId}:`);
    const matchesUser =
      Boolean(filter.userId) &&
      (entry.mentorId === filter.userId || entry.menteeId === filter.userId);

    if (matchesProject || matchesConversation || matchesUser) {
      cache.delete(key);
    }
  }
}

function setCachedAuthEntry(key: string, entry: CachedMessageAuth): void {
  const cache = getChatAuthCache();
  if (cache.size >= CHAT_AUTH_CACHE_MAX_ENTRIES) {
    const now = Date.now();
    for (const [existingKey, existingValue] of cache.entries()) {
      if (existingValue.expiresAt <= now) {
        cache.delete(existingKey);
      }
    }
    if (cache.size >= CHAT_AUTH_CACHE_MAX_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) {
        cache.delete(oldestKey);
      }
    }
  }
  cache.set(key, entry);
}

export interface PreparedChatMessage {
  clientMessageId: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  content: string;
  type: "TEXT";
  projectId: string | null;
  taskId: string | null;
  provisionalMessage: ChatMessageDTO;
  authMs: number;
}

export interface SendMessageResult {
  message: ChatMessageDTO;
  conversationId: string;
  recipientId: string;
  clientMessageId: string;
  wasDuplicate: boolean;
  persistMs: number;
}

export interface ReadReceiptResult {
  conversationId: string;
  readerId: string;
  readAt: string;
  count: number;
  messageIds?: string[];
}

interface AuthEvalRow {
  mentorId: string;
  menteeId: string;
  convProjectId: string | null;
  normScope: string;
  isParticipant: boolean;
  scopeOk: boolean;
  contextOk: boolean;
}

interface PersistedMessageRow {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  type: string;
  projectId: string | null;
  taskId: string | null;
  clientMessageId: string | null;
  readAt: Date | null;
  createdAt: Date;
  wasInserted: boolean;
}

const TRANSIENT_PRISMA_CODES = new Set([
  "P1001",
  "P1002",
  "P1008",
  "P1017",
  "P2024",
  "P2034",
]);

/**
 * Distinguishes transient database/network persistence failures (safe to retry
 * with the same clientMessageId) from permanent validation or authorization errors.
 */
export function isTransientPersistenceError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.statusCode >= 500;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return TRANSIENT_PRISMA_CODES.has(error.code);
  }
  if (
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientRustPanicError ||
    error instanceof Prisma.PrismaClientUnknownRequestError
  ) {
    return true;
  }
  return error instanceof Error;
}

/**
 * Validates payload, enforces rate limiting, and verifies live PostgreSQL
 * conversation + context authorization BEFORE optimistic broadcast (no DB write).
 */
export async function authorizeAndPrepareMessage(
  senderId: string,
  rawPayload: unknown
): Promise<PreparedChatMessage> {
  const tStart = performance.now();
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

  const {
    conversationId,
    clientMessageId: rawClientMessageId,
    content,
    type,
    projectId,
    taskId,
  } = parsed.data;
  const normalizedProjectId = projectId ?? null;
  const normalizedTaskId = taskId ?? null;
  const clientMessageId = rawClientMessageId || randomUUID();

  if (!normalizedProjectId && normalizedTaskId) {
    throw new BadRequestError("projectId is required when taskId is supplied.");
  }

  const cacheKey = buildAuthCacheKey(
    conversationId,
    senderId,
    normalizedProjectId,
    normalizedTaskId
  );
  const cache = getChatAuthCache();
  const nowMs = Date.now();
  const cached = cache.get(cacheKey);
  let recipientId: string;

  if (cached && cached.expiresAt > nowMs) {
    recipientId = cached.recipientId;
  } else {
    if (cached) {
      cache.delete(cacheKey);
    }

    const rows = await prisma.$queryRaw<AuthEvalRow[]>`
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
      )
      SELECT
        c."mentorId" AS "mentorId",
        c."menteeId" AS "menteeId",
        c."projectId" AS "convProjectId",
        c."normScope" AS "normScope",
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

    recipientId = senderId === row.mentorId ? row.menteeId : row.mentorId;
    setCachedAuthEntry(cacheKey, {
      recipientId,
      mentorId: row.mentorId,
      menteeId: row.menteeId,
      convProjectId: row.convProjectId,
      contextProjectId: normalizedProjectId,
      scope,
      expiresAt: nowMs + CHAT_AUTH_CACHE_TTL_MS,
    });
  }

  const createdAt = new Date().toISOString();
  const authMs = Math.round((performance.now() - tStart) * 100) / 100;

  return {
    clientMessageId,
    conversationId,
    senderId,
    recipientId,
    content,
    type,
    projectId: normalizedProjectId,
    taskId: normalizedTaskId,
    authMs,
    provisionalMessage: {
      id: `pending:${clientMessageId}`,
      clientMessageId,
      conversationId,
      senderId,
      content,
      type,
      projectId: normalizedProjectId,
      taskId: normalizedTaskId,
      readAt: null,
      createdAt,
      status: "sending",
      pending: true,
    },
  };
}

/**
 * Idempotently persists an already-authorized message to PostgreSQL using
 * (senderId, clientMessageId). Retries return the canonical persisted record
 * without creating duplicates.
 */
export async function persistPreparedChatMessage(
  prepared: PreparedChatMessage
): Promise<SendMessageResult> {
  const tStart = performance.now();
  const messageId = randomUUID();
  const now = new Date();

  const rows = await prisma.$queryRaw<PersistedMessageRow[]>`
    WITH ins AS (
      INSERT INTO "ChatMessage" (
        "id", "conversationId", "senderId", "content", "type",
        "projectId", "taskId", "clientMessageId", "createdAt", "updatedAt"
      )
      VALUES (
        ${messageId},
        ${prepared.conversationId},
        ${prepared.senderId},
        ${prepared.content},
        ${prepared.type},
        ${prepared.projectId}::text,
        ${prepared.taskId}::text,
        ${prepared.clientMessageId}::text,
        ${now},
        ${now}
      )
      ON CONFLICT ("senderId", "clientMessageId") DO NOTHING
      RETURNING
        "id", "conversationId", "senderId", "content", "type",
        "projectId", "taskId", "clientMessageId", "readAt", "createdAt",
        TRUE AS "wasInserted"
    ),
    upd AS (
      UPDATE "Conversation" c
      SET "lastMessageAt" = ${now}, "updatedAt" = ${now}
      FROM ins
      WHERE c."id" = ins."conversationId"
    ),
    existing AS (
      SELECT
        m."id", m."conversationId", m."senderId", m."content", m."type",
        m."projectId", m."taskId", m."clientMessageId", m."readAt", m."createdAt",
        FALSE AS "wasInserted"
      FROM "ChatMessage" m
      WHERE m."senderId" = ${prepared.senderId}
        AND m."clientMessageId" = ${prepared.clientMessageId}::text
        AND NOT EXISTS (SELECT 1 FROM ins)
      LIMIT 1
    )
    SELECT * FROM ins
    UNION ALL
    SELECT * FROM existing
    LIMIT 1
  `;

  const saved = rows[0];
  if (!saved) {
    throw new Error("Message could not be saved.");
  }

  const persistMs = Math.round((performance.now() - tStart) * 100) / 100;

  return {
    conversationId: prepared.conversationId,
    recipientId: prepared.recipientId,
    clientMessageId: saved.clientMessageId ?? prepared.clientMessageId,
    wasDuplicate: !saved.wasInserted,
    persistMs,
    message: {
      id: saved.id,
      clientMessageId: saved.clientMessageId ?? prepared.clientMessageId,
      conversationId: saved.conversationId,
      senderId: saved.senderId,
      content: saved.content,
      type: saved.type,
      projectId: saved.projectId,
      taskId: saved.taskId,
      readAt: saved.readAt ? saved.readAt.toISOString() : null,
      createdAt: saved.createdAt.toISOString(),
      status: "sent",
      pending: false,
      failed: false,
    },
  };
}

/**
 * Synchronous authorize + idempotent persist helper used by the HTTP POST route.
 */
export async function sendChatMessage(
  senderId: string,
  rawPayload: unknown
): Promise<SendMessageResult> {
  const prepared = await authorizeAndPrepareMessage(senderId, rawPayload);
  return persistPreparedChatMessage(prepared);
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
