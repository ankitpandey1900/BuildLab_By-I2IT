import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BadRequestError, ForbiddenError, NotFoundError } from "@/lib/errors";

export function isMissingChatSchemaError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2021" || error.code === "P2022")
  );
}

export interface AuthorizedConversation {
  id: string;
  menteeId: string;
  mentorId: string;
  lastMessageAt: Date | null;
  callerRole: "mentee" | "mentor";
}

/**
 * Verifies live against PostgreSQL that a mentee and mentor share at least
 * one open task in an unarchived project.
 */
export async function verifyOpenSharedTaskEligibility(
  menteeId: string,
  mentorId: string
): Promise<void> {
  if (!menteeId || !mentorId) {
    throw new ForbiddenError("Chat is unavailable: no active shared task.");
  }

  if (menteeId === mentorId) {
    throw new ForbiddenError("Cannot open a mentor conversation with yourself.");
  }

  let hasActiveSharedTask: { id: string } | null = null;
  try {
    hasActiveSharedTask = await prisma.projectTask.findFirst({
      where: {
        assigneeId: menteeId,
        mentorId,
        status: "open",
        project: {
          archivedAt: null,
        },
      },
      select: {
        id: true,
      },
    });
  } catch (error) {
    if (isMissingChatSchemaError(error)) {
      throw new ForbiddenError("Chat is unavailable: no active shared task.");
    }
    throw error;
  }

  if (!hasActiveSharedTask) {
    throw new ForbiddenError("Chat is unavailable: no active shared task.");
  }
}

/**
 * Verifies both conversation membership and live open shared task eligibility.
 * Preserves records if all tasks close, but denies access until a shared task reopens.
 */
export async function authorizeConversationAccess(
  conversationId: string,
  userId: string
): Promise<AuthorizedConversation> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      menteeId: true,
      mentorId: true,
      lastMessageAt: true,
    },
  });

  if (!conversation) {
    throw new NotFoundError("Conversation not found.");
  }

  const isMentee = conversation.menteeId === userId;
  const isMentor = conversation.mentorId === userId;

  if (!isMentee && !isMentor) {
    throw new ForbiddenError("You are not authorized to access this conversation.");
  }

  await verifyOpenSharedTaskEligibility(conversation.menteeId, conversation.mentorId);

  return {
    ...conversation,
    callerRole: isMentee ? "mentee" : "mentor",
  };
}

/**
 * Resolves and authorizes an open conversation pair from either caller side.
 */
export async function resolveAndAuthorizePair(
  callerId: string,
  input: { mentorId?: string; menteeId?: string }
): Promise<{ menteeId: string; mentorId: string }> {
  if (input.mentorId && input.menteeId) {
    if (callerId !== input.menteeId && callerId !== input.mentorId) {
      throw new ForbiddenError("You can only open conversations you participate in.");
    }
    await verifyOpenSharedTaskEligibility(input.menteeId, input.mentorId);
    return { menteeId: input.menteeId, mentorId: input.mentorId };
  }

  if (input.mentorId) {
    await verifyOpenSharedTaskEligibility(callerId, input.mentorId);
    return { menteeId: callerId, mentorId: input.mentorId };
  }

  if (input.menteeId) {
    await verifyOpenSharedTaskEligibility(input.menteeId, callerId);
    return { menteeId: input.menteeId, mentorId: callerId };
  }

  throw new BadRequestError("Either mentorId or menteeId is required.");
}

/**
 * Validates optional projectId and taskId context attached to a chat message.
 */
export async function validateMessageContext(
  projectId: string | null | undefined,
  taskId: string | null | undefined,
  menteeId: string,
  mentorId: string
): Promise<{ projectId: string | null; taskId: string | null }> {
  const normalizedProjectId = projectId ?? null;
  const normalizedTaskId = taskId ?? null;

  // General message: valid inside an already-authorized conversation
  if (!normalizedProjectId && !normalizedTaskId) {
    return { projectId: null, taskId: null };
  }

  if (!normalizedProjectId && normalizedTaskId) {
    throw new BadRequestError("projectId is required when taskId is supplied.");
  }

  // Task-specific message: task must belong to projectId and link this mentee-mentor pair
  if (normalizedProjectId && normalizedTaskId) {
    const matchingTask = await prisma.projectTask.findFirst({
      where: {
        id: normalizedTaskId,
        projectId: normalizedProjectId,
        assigneeId: menteeId,
        mentorId,
        project: {
          archivedAt: null,
        },
      },
      select: { id: true },
    });

    if (!matchingTask) {
      throw new ForbiddenError(
        "Task context is invalid or does not belong to this conversation."
      );
    }

    return { projectId: normalizedProjectId, taskId: normalizedTaskId };
  }

  // Project-specific message: project must be active and associated with the pair
  const matchingProject = await prisma.project.findFirst({
    where: {
      id: normalizedProjectId!,
      archivedAt: null,
      OR: [
        {
          tasks: {
            some: {
              assigneeId: menteeId,
              mentorId,
              status: "open",
            },
          },
        },
        {
          AND: [
            {
              OR: [
                { ownerId: menteeId },
                { members: { some: { userId: menteeId } } },
              ],
            },
            {
              OR: [
                { ownerId: mentorId },
                { members: { some: { userId: mentorId } } },
              ],
            },
          ],
        },
      ],
    },
    select: { id: true },
  });

  if (!matchingProject) {
    throw new ForbiddenError("Project context is unavailable for this conversation.");
  }

  return { projectId: normalizedProjectId, taskId: null };
}
