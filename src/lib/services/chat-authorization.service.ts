import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BadRequestError, ForbiddenError, NotFoundError } from "@/lib/errors";
import {
  CHAT_SCOPES,
  ChatScope,
  OPEN_TASK_STATUSES,
} from "@/lib/services/chat-types";

export function isMissingChatSchemaError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2021" || error.code === "P2022")
  );
}

export function normalizeChatScope(scope: string | null | undefined): ChatScope {
  if (scope && (CHAT_SCOPES as readonly string[]).includes(scope)) {
    return scope as ChatScope;
  }
  return "MENTEE_MENTOR";
}

export function buildConversationScopeKey(
  scope: ChatScope,
  projectId: string | null,
  primaryUserId: string,
  secondaryUserId: string
): string {
  return `${scope}:${projectId ?? "global"}:${primaryUserId}:${secondaryUserId}`;
}

export interface AuthorizedConversation {
  id: string;
  menteeId: string;
  mentorId: string;
  projectId: string | null;
  scope: ChatScope;
  lastMessageAt: Date | null;
  callerRole: "mentee" | "mentor";
}

export interface ResolvedConversationTarget {
  scope: ChatScope;
  projectId: string | null;
  mentorId: string; // Mentor or Project Owner (primary role holder)
  menteeId: string; // Mentee, Assignee, or Project Member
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
        status: { in: [...OPEN_TASK_STATUSES] },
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
 * Verifies live against PostgreSQL that `ownerId` owns `projectId` (unarchived)
 * and `memberId` is an accepted member of that project. Independent of task status.
 */
export async function verifyProjectOwnerEligibility(
  ownerId: string,
  memberId: string,
  projectId: string
): Promise<void> {
  if (!ownerId || !memberId || !projectId) {
    throw new ForbiddenError("Project owner chat is unavailable.");
  }

  if (ownerId === memberId) {
    throw new ForbiddenError("Cannot open a project chat with yourself.");
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      ownerId: true,
      archivedAt: true,
      members: {
        where: { userId: memberId },
        select: { id: true, role: true },
      },
    },
  });

  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  if (project.archivedAt !== null) {
    throw new ForbiddenError("Chat is unavailable for archived projects.");
  }

  if (project.ownerId !== ownerId) {
    throw new ForbiddenError(
      "Only the current project owner can open owner chat for this project."
    );
  }

  if (project.members.length === 0) {
    throw new ForbiddenError("Target user is not a member of this project.");
  }
}

/**
 * Verifies live against PostgreSQL that `mentorId` has at least one OPEN task
 * in `projectId` (unarchived) and `assigneeId` is assigned to at least one task
 * in `projectId` (not filtered by shared task).
 */
export async function verifyProjectMentorEligibility(
  mentorId: string,
  assigneeId: string,
  projectId: string
): Promise<void> {
  if (!mentorId || !assigneeId || !projectId) {
    throw new ForbiddenError("Project mentor chat is unavailable.");
  }

  if (mentorId === assigneeId) {
    throw new ForbiddenError("Cannot open a mentor conversation with yourself.");
  }

  let project: { id: string; archivedAt: Date | null } | null = null;
  let openMentoredTask: { id: string } | null = null;
  let assigneeTask: { id: string } | null = null;
  let missingSchema = false;

  const [fetchedProject, taskResults] = await Promise.all([
    prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        archivedAt: true,
      },
    }),
    Promise.all([
      prisma.projectTask.findFirst({
        where: {
          projectId,
          mentorId,
          status: { in: [...OPEN_TASK_STATUSES] },
        },
        select: { id: true },
      }),
      prisma.projectTask.findFirst({
        where: {
          projectId,
          assigneeId,
        },
        select: { id: true },
      }),
    ]).catch((error) => {
      if (isMissingChatSchemaError(error)) {
        missingSchema = true;
        return [null, null] as const;
      }
      throw error;
    }),
  ]);

  project = fetchedProject;
  [openMentoredTask, assigneeTask] = taskResults;

  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  if (project.archivedAt !== null) {
    throw new ForbiddenError("Chat is unavailable for archived projects.");
  }

  if (missingSchema) {
    throw new ForbiddenError(
      "Chat is unavailable: no open mentored task in this project."
    );
  }

  if (!openMentoredTask) {
    throw new ForbiddenError(
      "Chat is unavailable: mentor has no open task in this project."
    );
  }

  if (!assigneeTask) {
    throw new ForbiddenError(
      "Target user does not have an assigned task in this project."
    );
  }
}

export async function verifyAuthorizedConversationScope(
  conversation: {
    menteeId: string;
    mentorId: string;
    projectId: string | null;
    scope: ChatScope;
  }
): Promise<void> {
  if (conversation.scope === "PROJECT_OWNER") {
    if (!conversation.projectId) {
      throw new ForbiddenError("Invalid project-scoped owner conversation.");
    }
    await verifyProjectOwnerEligibility(
      conversation.mentorId,
      conversation.menteeId,
      conversation.projectId
    );
    return;
  }

  if (conversation.scope === "PROJECT_MENTOR") {
    if (!conversation.projectId) {
      throw new ForbiddenError("Invalid project-scoped mentor conversation.");
    }
    await verifyProjectMentorEligibility(
      conversation.mentorId,
      conversation.menteeId,
      conversation.projectId
    );
    return;
  }

  await verifyOpenSharedTaskEligibility(
    conversation.menteeId,
    conversation.mentorId
  );
}

/**
 * Verifies both conversation membership and live authorization rules according
 * to the conversation scope (`MENTEE_MENTOR`, `PROJECT_MENTOR`, `PROJECT_OWNER`).
 * Records remain preserved when tasks close and restore when reopened.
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
      projectId: true,
      scope: true,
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

  const scope = normalizeChatScope(conversation.scope);
  await verifyAuthorizedConversationScope({
    menteeId: conversation.menteeId,
    mentorId: conversation.mentorId,
    projectId: conversation.projectId,
    scope,
  });

  return {
    id: conversation.id,
    menteeId: conversation.menteeId,
    mentorId: conversation.mentorId,
    projectId: conversation.projectId,
    scope,
    lastMessageAt: conversation.lastMessageAt,
    callerRole: isMentee ? "mentee" : "mentor",
  };
}

/**
 * Resolves and authorizes a conversation pair across Owner, Mentor, and Mentee scopes.
 */
export async function resolveAndAuthorizeConversationTarget(
  callerId: string,
  input: {
    scope?: ChatScope;
    projectId?: string;
    targetUserId?: string;
    mentorId?: string;
    menteeId?: string;
  }
): Promise<ResolvedConversationTarget> {
  if (input.scope === "PROJECT_OWNER") {
    const projectId = input.projectId;
    if (!projectId) {
      throw new BadRequestError("projectId is required for owner chat.");
    }

    const candidateMemberIds = Array.from(
      new Set(
        [callerId, input.targetUserId, input.menteeId].filter(
          (id): id is string => Boolean(id)
        )
      )
    );

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        ownerId: true,
        archivedAt: true,
        members: {
          where: { userId: { in: candidateMemberIds } },
          select: { id: true, userId: true },
        },
      },
    });

    if (!project) {
      throw new NotFoundError("Project not found.");
    }

    if (project.archivedAt !== null) {
      throw new ForbiddenError("Chat is unavailable for archived projects.");
    }

    let ownerId: string;
    let memberId: string;

    if (callerId === project.ownerId) {
      ownerId = callerId;
      memberId = input.targetUserId ?? input.menteeId ?? "";
      if (!memberId) {
        throw new BadRequestError("targetUserId is required for owner chat.");
      }
    } else {
      ownerId = project.ownerId;
      memberId = callerId;
      const requestedTarget = input.targetUserId ?? input.mentorId;
      if (requestedTarget && requestedTarget !== project.ownerId) {
        throw new ForbiddenError(
          "Only the project owner or target member can access this project chat."
        );
      }
    }

    if (ownerId === memberId) {
      throw new ForbiddenError("Cannot open a project chat with yourself.");
    }

    if (!project.members.some((m) => m.userId === memberId)) {
      throw new ForbiddenError("Target user is not a member of this project.");
    }

    return {
      scope: "PROJECT_OWNER",
      projectId,
      mentorId: ownerId,
      menteeId: memberId,
    };
  }

  if (input.scope === "PROJECT_MENTOR") {
    const projectId = input.projectId;
    if (!projectId) {
      throw new BadRequestError("projectId is required for project mentor chat.");
    }

    const targetId = input.targetUserId ?? input.menteeId;
    if (!targetId) {
      throw new BadRequestError("targetUserId is required for project mentor chat.");
    }

    if (input.mentorId && input.mentorId !== callerId) {
      throw new ForbiddenError("You can only open mentor chat as yourself.");
    }

    const mentorId = callerId;
    const assigneeId = targetId;

    const [eligibilityOutcome, existingProjectMentor, sharedOpenTaskInProject] =
      await Promise.all([
        verifyProjectMentorEligibility(mentorId, assigneeId, projectId)
          .then(() => null)
          .catch((error: unknown) => error),
        prisma.conversation.findFirst({
          where: {
            scope: "PROJECT_MENTOR",
            projectId,
            mentorId,
            menteeId: assigneeId,
          },
          select: { id: true },
        }),
        prisma.projectTask
          .findFirst({
            where: {
              projectId,
              mentorId,
              assigneeId,
              status: { in: [...OPEN_TASK_STATUSES] },
            },
            select: { id: true },
          })
          .catch(() => null),
      ]);

    if (eligibilityOutcome) {
      throw eligibilityOutcome;
    }

    // If a project-scoped mentor conversation already exists, keep using it.
    // Otherwise, if this mentor & assignee already share an open task in this project,
    // converge on the unified MENTEE_MENTOR room so both UIs stay in sync in real time.
    if (!existingProjectMentor && sharedOpenTaskInProject) {
      return {
        scope: "MENTEE_MENTOR",
        projectId: null,
        mentorId,
        menteeId: assigneeId,
      };
    }

    return {
      scope: "PROJECT_MENTOR",
      projectId,
      mentorId,
      menteeId: assigneeId,
    };
  }

  // Legacy / Mentee-Mentor task-based flow
  const pair = await resolveAndAuthorizePair(callerId, {
    mentorId: input.mentorId ?? input.targetUserId,
    menteeId: input.menteeId,
  });

  return {
    scope: "MENTEE_MENTOR",
    projectId: null,
    mentorId: pair.mentorId,
    menteeId: pair.menteeId,
  };
}

/**
 * Resolves and authorizes an open MENTEE_MENTOR pair from either caller side.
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
 * Enforces strict cross-project isolation for project-scoped conversations.
 */
export async function validateMessageContext(
  projectId: string | null | undefined,
  taskId: string | null | undefined,
  conversation: {
    scope: ChatScope;
    projectId: string | null;
    menteeId: string;
    mentorId: string;
  }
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

  // Project-scoped conversations: forbid attaching context from another project
  if (
    conversation.scope === "PROJECT_OWNER" ||
    conversation.scope === "PROJECT_MENTOR"
  ) {
    if (!conversation.projectId || normalizedProjectId !== conversation.projectId) {
      throw new ForbiddenError(
        "Cross-project context is not allowed in a project-scoped conversation."
      );
    }

    if (normalizedTaskId) {
      const taskWhere: Prisma.ProjectTaskWhereInput = {
        id: normalizedTaskId,
        projectId: conversation.projectId,
        project: { archivedAt: null },
      };

      if (conversation.scope === "PROJECT_MENTOR") {
        taskWhere.OR = [
          { assigneeId: conversation.menteeId },
          { mentorId: conversation.mentorId },
        ];
      }

      const matchingTask = await prisma.projectTask.findFirst({
        where: taskWhere,
        select: { id: true },
      });

      if (!matchingTask) {
        throw new ForbiddenError(
          "Task context is invalid or does not belong to this project conversation."
        );
      }

      return { projectId: normalizedProjectId, taskId: normalizedTaskId };
    }

    return { projectId: normalizedProjectId, taskId: null };
  }

  // MENTEE_MENTOR scope: task must link this pair; project must be associated with the pair
  if (normalizedProjectId && normalizedTaskId) {
    const matchingTask = await prisma.projectTask.findFirst({
      where: {
        id: normalizedTaskId,
        projectId: normalizedProjectId,
        assigneeId: conversation.menteeId,
        mentorId: conversation.mentorId,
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

  const matchingProject = await prisma.project.findFirst({
    where: {
      id: normalizedProjectId!,
      archivedAt: null,
      OR: [
        {
          tasks: {
            some: {
              assigneeId: conversation.menteeId,
              mentorId: conversation.mentorId,
              status: { in: [...OPEN_TASK_STATUSES] },
            },
          },
        },
        {
          AND: [
            {
              OR: [
                { ownerId: conversation.menteeId },
                { members: { some: { userId: conversation.menteeId } } },
              ],
            },
            {
              OR: [
                { ownerId: conversation.mentorId },
                { members: { some: { userId: conversation.mentorId } } },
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
