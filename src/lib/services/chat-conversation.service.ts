import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  buildConversationScopeKey,
  normalizeChatScope,
  verifyOpenSharedTaskEligibility,
  verifyProjectMentorEligibility,
  verifyProjectOwnerEligibility,
} from "@/lib/services/chat-authorization.service";
import type { ChatScope } from "@/lib/services/chat-types";

export interface ConversationRecord {
  id: string;
  mentorId: string;
  menteeId: string;
  projectId: string | null;
  scope: ChatScope;
  lastMessageAt: Date | null;
  createdAt: Date;
}

const conversationSelect = {
  id: true,
  mentorId: true,
  menteeId: true,
  projectId: true,
  scope: true,
  lastMessageAt: true,
  createdAt: true,
} as const;

function toConversationRecord(row: {
  id: string;
  mentorId: string;
  menteeId: string;
  projectId: string | null;
  scope: string;
  lastMessageAt: Date | null;
  createdAt: Date;
}): ConversationRecord {
  return {
    id: row.id,
    mentorId: row.mentorId,
    menteeId: row.menteeId,
    projectId: row.projectId,
    scope: normalizeChatScope(row.scope),
    lastMessageAt: row.lastMessageAt,
    createdAt: row.createdAt,
  };
}

/**
 * Finds or creates the single unique Conversation for an authorized participant pair
 * and optional project scope. Handles concurrent creation safely via scopeKey P2002 recovery.
 */
export async function openOrCreateScopedConversation(
  input: {
    scope: ChatScope;
    projectId: string | null;
    mentorId: string;
    menteeId: string;
  },
  options?: { skipEligibilityCheck?: boolean }
): Promise<ConversationRecord> {
  const verifyEligibility = async () => {
    if (options?.skipEligibilityCheck) return;
    if (input.scope === "PROJECT_OWNER") {
      await verifyProjectOwnerEligibility(
        input.mentorId,
        input.menteeId,
        input.projectId ?? ""
      );
    } else if (input.scope === "PROJECT_MENTOR") {
      await verifyProjectMentorEligibility(
        input.mentorId,
        input.menteeId,
        input.projectId ?? ""
      );
    } else {
      await verifyOpenSharedTaskEligibility(input.menteeId, input.mentorId);
    }
  };

  const normalizedProjectId = input.scope === "MENTEE_MENTOR" ? null : input.projectId;
  const scopeKey = buildConversationScopeKey(
    input.scope,
    normalizedProjectId,
    input.mentorId,
    input.menteeId
  );

  // Run eligibility check and existing-conversation lookup concurrently
  const [eligibilityResult, existingResult] = await Promise.allSettled([
    verifyEligibility(),
    prisma.conversation.findFirst({
      where: {
        OR: [
          { scopeKey },
          {
            scope: input.scope,
            projectId: normalizedProjectId,
            mentorId: input.mentorId,
            menteeId: input.menteeId,
          },
        ],
      },
      select: conversationSelect,
    }),
  ]);

  if (eligibilityResult.status === "rejected") {
    throw eligibilityResult.reason;
  }
  if (existingResult.status === "rejected") {
    throw existingResult.reason;
  }

  if (existingResult.value) {
    return toConversationRecord(existingResult.value);
  }

  try {
    const created = await prisma.conversation.create({
      data: {
        scope: input.scope,
        projectId: normalizedProjectId,
        mentorId: input.mentorId,
        menteeId: input.menteeId,
        scopeKey,
      },
      select: conversationSelect,
    });
    return toConversationRecord(created);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const winner = await prisma.conversation.findFirst({
        where: {
          OR: [
            { scopeKey },
            {
              scope: input.scope,
              projectId: normalizedProjectId,
              mentorId: input.mentorId,
              menteeId: input.menteeId,
            },
          ],
        },
        select: conversationSelect,
      });
      if (winner) {
        return toConversationRecord(winner);
      }
    }
    throw error;
  }
}

/**
 * Backward-compatible helper for MENTEE_MENTOR conversations.
 */
export async function openOrCreateConversation(
  menteeId: string,
  mentorId: string
): Promise<ConversationRecord> {
  return openOrCreateScopedConversation({
    scope: "MENTEE_MENTOR",
    projectId: null,
    mentorId,
    menteeId,
  });
}
