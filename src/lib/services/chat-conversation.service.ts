import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyOpenSharedTaskEligibility } from "@/lib/services/chat-authorization.service";

export interface ConversationRecord {
  id: string;
  mentorId: string;
  menteeId: string;
  lastMessageAt: Date | null;
  createdAt: Date;
}

const conversationSelect = {
  id: true,
  mentorId: true,
  menteeId: true,
  lastMessageAt: true,
  createdAt: true,
} as const;

/**
 * Finds or creates the single unique Conversation for a verified mentee-mentor pair.
 * Handles concurrent creation safely via PostgreSQL unique constraint recovery.
 */
export async function openOrCreateConversation(
  menteeId: string,
  mentorId: string
): Promise<ConversationRecord> {
  await verifyOpenSharedTaskEligibility(menteeId, mentorId);

  try {
    return await prisma.conversation.upsert({
      where: {
        mentorId_menteeId: {
          mentorId,
          menteeId,
        },
      },
      create: {
        mentorId,
        menteeId,
      },
      update: {},
      select: conversationSelect,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const existing = await prisma.conversation.findUnique({
        where: {
          mentorId_menteeId: {
            mentorId,
            menteeId,
          },
        },
        select: conversationSelect,
      });
      if (existing) {
        return existing;
      }
    }
    throw error;
  }
}
