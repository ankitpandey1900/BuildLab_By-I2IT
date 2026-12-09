import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BadRequestError, UnauthorizedError } from "@/lib/errors";
import {
  authorizeConversationAccess,
  isMissingChatSchemaError,
  verifyOpenSharedTaskEligibility,
} from "@/lib/services/chat-authorization.service";
import {
  ChatMentorTabDTO,
  ChatMessageDTO,
  ChatSidebarProjectDTO,
  InitialChatDataDTO,
} from "@/lib/services/chat-types";

interface LatestMessageRow {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  type: string;
  projectId: string | null;
  taskId: string | null;
  readAt: Date | null;
  createdAt: Date;
}

const INITIAL_MESSAGE_LIMIT = 10;

function toMessageDTO(row: {
  id: string;
  conversationId?: string;
  senderId: string;
  content: string;
  type: string;
  projectId: string | null;
  taskId: string | null;
  readAt: Date | null;
  createdAt: Date;
}): ChatMessageDTO {
  return {
    id: row.id,
    senderId: row.senderId,
    content: row.content,
    type: row.type,
    projectId: row.projectId,
    taskId: row.taskId,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Fetches latest 10 non-deleted messages per conversation in a single query
 * (no N+1 loop), returning messages sorted oldest -> newest within each bucket.
 */
async function fetchLatestMessagesByConversation(
  conversationIds: string[]
): Promise<Map<string, ChatMessageDTO[]>> {
  const result = new Map<string, ChatMessageDTO[]>();
  if (conversationIds.length === 0) {
    return result;
  }

  const rows = await prisma.$queryRaw<LatestMessageRow[]>`
    SELECT "id", "conversationId", "senderId", "content", "type", "projectId", "taskId", "readAt", "createdAt"
    FROM (
      SELECT
        "id",
        "conversationId",
        "senderId",
        "content",
        "type",
        "projectId",
        "taskId",
        "readAt",
        "createdAt",
        ROW_NUMBER() OVER (PARTITION BY "conversationId" ORDER BY "createdAt" DESC, "id" DESC) AS rn
      FROM "ChatMessage"
      WHERE "conversationId" IN (${Prisma.join(conversationIds)})
        AND "deletedAt" IS NULL
    ) ranked
    WHERE ranked.rn <= ${INITIAL_MESSAGE_LIMIT}
    ORDER BY ranked."createdAt" ASC, ranked."id" ASC
  `;

  for (const row of rows) {
    const list = result.get(row.conversationId) ?? [];
    list.push(toMessageDTO(row));
    result.set(row.conversationId, list);
  }

  return result;
}

/**
 * Builds the initial GET /api/chat payload (and optional ?mentor={mentorId} view).
 * Only mentors with at least one open shared task in an unarchived project are eligible.
 */
export async function getInitialChatPayload(
  authenticatedUserId: string,
  requestedMentorId?: string | null
): Promise<InitialChatDataDTO> {
  const currentUser = await prisma.user.findUnique({
    where: { id: authenticatedUserId },
    select: {
      id: true,
      name: true,
      image: true,
    },
  });

  if (!currentUser) {
    throw new UnauthorizedError("User account not found.");
  }

  if (requestedMentorId) {
    await verifyOpenSharedTaskEligibility(authenticatedUserId, requestedMentorId);
  }

  // Query all open tasks assigned to the authenticated mentee with an assigned mentor
  let openTasks;
  try {
    openTasks = await prisma.projectTask.findMany({
      where: {
        assigneeId: authenticatedUserId,
        mentorId: { not: null },
        status: "open",
        project: {
          archivedAt: null,
        },
      },
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        projectId: true,
        project: {
          select: {
            id: true,
            name: true,
          },
        },
        assignee: {
          select: {
            id: true,
            name: true,
            image: true,
          },
        },
        mentor: {
          select: {
            id: true,
            name: true,
            image: true,
          },
        },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  } catch (error) {
    if (isMissingChatSchemaError(error)) {
      console.warn(
        "Mentor chat schema columns (ProjectTask.assigneeId / mentorId) are missing in the current database. Returning empty workspace."
      );
      return {
        currentUser: {
          id: currentUser.id,
          name: currentUser.name,
          image: currentUser.image ?? null,
        },
        selectedMentorId: null,
        mentors: [],
        projects: [],
      };
    }
    throw error;
  }

  // Deduplicate mentors and group open tasks by project for the sidebar
  const mentorMap = new Map<string, { id: string; name: string; image: string | null }>();
  const projectMap = new Map<string, ChatSidebarProjectDTO>();

  for (const task of openTasks) {
    if (!task.mentor) continue;

    if (!mentorMap.has(task.mentor.id)) {
      mentorMap.set(task.mentor.id, {
        id: task.mentor.id,
        name: task.mentor.name,
        image: task.mentor.image ?? null,
      });
    }

    let projectEntry = projectMap.get(task.project.id);
    if (!projectEntry) {
      projectEntry = {
        id: task.project.id,
        name: task.project.name,
        tasks: [],
      };
      projectMap.set(task.project.id, projectEntry);
    }

    projectEntry.tasks.push({
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status,
      projectId: task.projectId,
      assignee: task.assignee
        ? {
            id: task.assignee.id,
            name: task.assignee.name,
            image: task.assignee.image ?? null,
          }
        : null,
      mentor: {
        id: task.mentor.id,
        name: task.mentor.name,
        image: task.mentor.image ?? null,
      },
    });
  }

  const targetMentorIds = Array.from(mentorMap.keys());
  if (requestedMentorId && targetMentorIds.includes(requestedMentorId)) {
    // Ensure requested mentor tab appears first while preserving all eligible mentor tabs
    targetMentorIds.sort((a, b) => (a === requestedMentorId ? -1 : b === requestedMentorId ? 1 : 0));
  }

  let conversations: Array<{ id: string; mentorId: string; lastMessageAt: Date | null }> = [];
  if (targetMentorIds.length > 0) {
    try {
      conversations = await prisma.conversation.findMany({
        where: {
          menteeId: authenticatedUserId,
          mentorId: { in: targetMentorIds },
        },
        select: {
          id: true,
          mentorId: true,
          lastMessageAt: true,
        },
      });
    } catch (error) {
      if (!isMissingChatSchemaError(error)) {
        throw error;
      }
      console.warn("Conversation table not yet migrated; continuing with null conversations.");
    }
  }

  const conversationByMentor = new Map(
    conversations.map((conv) => [conv.mentorId, conv])
  );

  const messagesByConversation = await fetchLatestMessagesByConversation(
    conversations.map((conv) => conv.id)
  );

  const mentors: ChatMentorTabDTO[] = targetMentorIds.map((mentorId) => {
    const mentor = mentorMap.get(mentorId)!;
    const conv = conversationByMentor.get(mentorId) ?? null;

    return {
      id: mentor.id,
      name: mentor.name,
      image: mentor.image,
      conversation: conv
        ? {
            id: conv.id,
            lastMessageAt: conv.lastMessageAt ? conv.lastMessageAt.toISOString() : null,
          }
        : null,
      messages: conv ? (messagesByConversation.get(conv.id) ?? []) : [],
    };
  });

  return {
    currentUser: {
      id: currentUser.id,
      name: currentUser.name,
      image: currentUser.image ?? null,
    },
    selectedMentorId: requestedMentorId ?? null,
    mentors,
    projects: Array.from(projectMap.values()),
  };
}

/**
 * Loads cursor-paginated older message history for an authorized conversation.
 * Returns chronological order (oldest -> newest) for the retrieved page.
 */
export async function getConversationMessagesPage(
  conversationId: string,
  authenticatedUserId: string,
  cursor?: string | null,
  limit: number = 20
): Promise<{
  conversationId: string;
  messages: ChatMessageDTO[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  await authorizeConversationAccess(conversationId, authenticatedUserId);

  const safeLimit = Math.min(Math.max(1, limit), 50);

  if (cursor) {
    const cursorMsg = await prisma.chatMessage.findFirst({
      where: {
        id: cursor,
        conversationId,
        deletedAt: null,
      },
      select: { id: true },
    });

    if (!cursorMsg) {
      throw new BadRequestError("Invalid pagination cursor for this conversation.");
    }
  }

  const fetchedDesc = await prisma.chatMessage.findMany({
    where: {
      conversationId,
      deletedAt: null,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: safeLimit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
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

  const hasMore = fetchedDesc.length > safeLimit;
  const pageDesc = hasMore ? fetchedDesc.slice(0, safeLimit) : fetchedDesc;
  const chronological = pageDesc.reverse().map(toMessageDTO);
  const nextCursor = hasMore ? chronological[0]?.id ?? null : null;

  return {
    conversationId,
    messages: chronological,
    nextCursor,
    hasMore,
  };
}
