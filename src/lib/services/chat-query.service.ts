import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BadRequestError, UnauthorizedError } from "@/lib/errors";
import {
  authorizeConversationAccess,
  isMissingChatSchemaError,
  normalizeChatScope,
  verifyOpenSharedTaskEligibility,
} from "@/lib/services/chat-authorization.service";
import { getOnlineUserIds } from "@/lib/services/chat-socket.service";
import {
  ChatMentorProjectDTO,
  ChatMentorTabDTO,
  ChatMessageDTO,
  ChatOwnerProjectDTO,
  ChatParticipantConversationDTO,
  ChatSidebarProjectDTO,
  ChatSidebarTaskDTO,
  InitialChatDataDTO,
  OPEN_TASK_STATUSES,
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

interface ConversationBrief {
  id: string;
  mentorId: string;
  menteeId: string;
  projectId: string | null;
  scope: string;
  lastMessageAt: Date | null;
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
    conversationId: row.conversationId,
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

  try {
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
  } catch (error) {
    if (!isMissingChatSchemaError(error)) {
      throw error;
    }
  }

  return result;
}

/**
 * Computes unread incoming message counts per conversation in a single grouped query.
 */
async function fetchUnreadCountsByConversation(
  conversationIds: string[],
  viewerId: string
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (conversationIds.length === 0) {
    return counts;
  }

  try {
    const grouped = await prisma.chatMessage.groupBy({
      by: ["conversationId"],
      where: {
        conversationId: { in: conversationIds },
        senderId: { not: viewerId },
        readAt: null,
        deletedAt: null,
      },
      _count: {
        _all: true,
      },
    });

    for (const entry of grouped) {
      counts.set(entry.conversationId, entry._count._all);
    }
  } catch (error) {
    if (!isMissingChatSchemaError(error)) {
      throw error;
    }
  }

  return counts;
}

/**
 * Discovers eligible MENTEE_MENTOR peers & open tasks for the caller as mentee.
 */
async function loadMenteeSectionData(
  authenticatedUserId: string,
  requestedMentorId?: string | null
) {
  const openTasks = await prisma.projectTask.findMany({
    where: {
      assigneeId: authenticatedUserId,
      mentorId: { not: null },
      status: { in: [...OPEN_TASK_STATUSES] },
      project: { archivedAt: null },
    },
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      projectId: true,
      project: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true, image: true } },
      mentor: { select: { id: true, name: true, image: true } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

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
    targetMentorIds.sort((a, b) =>
      a === requestedMentorId ? -1 : b === requestedMentorId ? 1 : 0
    );
  }

  let conversations: ConversationBrief[] = [];
  if (targetMentorIds.length > 0) {
    conversations = await prisma.conversation.findMany({
      where: {
        scope: "MENTEE_MENTOR",
        menteeId: authenticatedUserId,
        mentorId: { in: targetMentorIds },
      },
      select: {
        id: true,
        mentorId: true,
        menteeId: true,
        projectId: true,
        scope: true,
        lastMessageAt: true,
      },
    });
  }

  return {
    mentorMap,
    targetMentorIds,
    projects: Array.from(projectMap.values()),
    conversationByMentor: new Map(conversations.map((c) => [c.mentorId, c])),
  };
}

/**
 * Loads active projects owned by the caller along with all accepted project members
 * and any existing PROJECT_OWNER conversations.
 */
async function loadOwnerSectionData(authenticatedUserId: string) {
  const ownedProjects = await prisma.project.findMany({
    where: {
      ownerId: authenticatedUserId,
      archivedAt: null,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      members: {
        where: { userId: { not: authenticatedUserId } },
        select: {
          role: true,
          user: {
            select: { id: true, name: true, image: true },
          },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
  });

  const ownedProjectIds = ownedProjects.map((p) => p.id);
  let ownerConversations: ConversationBrief[] = [];
  if (ownedProjectIds.length > 0) {
    ownerConversations = await prisma.conversation.findMany({
      where: {
        scope: "PROJECT_OWNER",
        mentorId: authenticatedUserId,
        projectId: { in: ownedProjectIds },
      },
      select: {
        id: true,
        mentorId: true,
        menteeId: true,
        projectId: true,
        scope: true,
        lastMessageAt: true,
      },
    });
  }

  const convByProjectMember = new Map<string, ConversationBrief>();
  for (const conv of ownerConversations) {
    if (!conv.projectId) continue;
    convByProjectMember.set(`${conv.projectId}:${conv.menteeId}`, conv);
  }

  return { ownedProjects, convByProjectMember };
}

/**
 * Loads unarchived projects where the caller mentors at least one OPEN task,
 * together with EVERY task assignee in those projects (regardless of shared task).
 */
async function loadMentorSectionData(authenticatedUserId: string) {
  const mentoredProjects = await prisma.project.findMany({
    where: {
      archivedAt: null,
      tasks: {
        some: {
          mentorId: authenticatedUserId,
          status: { in: [...OPEN_TASK_STATUSES] },
        },
      },
    },
    select: {
      id: true,
      name: true,
      slug: true,
      tasks: {
        where: {
          OR: [
            { assigneeId: { not: null } },
            { mentorId: authenticatedUserId },
          ],
        },
        select: {
          id: true,
          title: true,
          description: true,
          status: true,
          projectId: true,
          assigneeId: true,
          mentorId: true,
          assignee: { select: { id: true, name: true, image: true } },
          mentor: { select: { id: true, name: true, image: true } },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
  });

  const mentoredProjectIds = mentoredProjects.map((p) => p.id);
  const allAssigneeIds = Array.from(
    new Set(
      mentoredProjects.flatMap((p) =>
        p.tasks
          .map((t) => t.assigneeId)
          .filter((id): id is string => Boolean(id && id !== authenticatedUserId))
      )
    )
  );

  let projectMentorConvs: ConversationBrief[] = [];
  let sharedMentorConvs: ConversationBrief[] = [];

  if (mentoredProjectIds.length > 0 && allAssigneeIds.length > 0) {
    [projectMentorConvs, sharedMentorConvs] = await Promise.all([
      prisma.conversation.findMany({
        where: {
          scope: "PROJECT_MENTOR",
          mentorId: authenticatedUserId,
          projectId: { in: mentoredProjectIds },
          menteeId: { in: allAssigneeIds },
        },
        select: {
          id: true,
          mentorId: true,
          menteeId: true,
          projectId: true,
          scope: true,
          lastMessageAt: true,
        },
      }),
      prisma.conversation.findMany({
        where: {
          scope: "MENTEE_MENTOR",
          mentorId: authenticatedUserId,
          menteeId: { in: allAssigneeIds },
        },
        select: {
          id: true,
          mentorId: true,
          menteeId: true,
          projectId: true,
          scope: true,
          lastMessageAt: true,
        },
      }),
    ]);
  }

  const projectMentorByKey = new Map<string, ConversationBrief>();
  for (const conv of projectMentorConvs) {
    if (!conv.projectId) continue;
    projectMentorByKey.set(`${conv.projectId}:${conv.menteeId}`, conv);
  }

  const sharedMentorByAssignee = new Map<string, ConversationBrief>(
    sharedMentorConvs.map((conv) => [conv.menteeId, conv])
  );

  return {
    mentoredProjects,
    projectMentorByKey,
    sharedMentorByAssignee,
  };
}

/**
 * Loads active PROJECT_OWNER and PROJECT_MENTOR conversations where the caller
 * is the receiving member/assignee (`menteeId === authenticatedUserId`), verified live
 * against ownership/membership and project open-task eligibility.
 */
async function loadDirectParticipantConversations(authenticatedUserId: string) {
  const candidates = await prisma.conversation.findMany({
    where: {
      menteeId: authenticatedUserId,
      scope: { in: ["PROJECT_OWNER", "PROJECT_MENTOR"] },
      project: { archivedAt: null },
    },
    select: {
      id: true,
      mentorId: true,
      menteeId: true,
      projectId: true,
      scope: true,
      lastMessageAt: true,
      mentor: { select: { id: true, name: true, image: true } },
      project: {
        select: {
          id: true,
          name: true,
          ownerId: true,
          members: {
            where: { userId: authenticatedUserId },
            select: { role: true },
          },
          tasks: {
            where: {
              OR: [
                { assigneeId: authenticatedUserId },
                { status: { in: [...OPEN_TASK_STATUSES] } },
              ],
            },
            select: {
              assigneeId: true,
              mentorId: true,
              status: true,
            },
          },
        },
      },
    },
    orderBy: [{ lastMessageAt: "desc" }, { createdAt: "desc" }],
  });

  return candidates.filter((conv) => {
    if (!conv.project || !conv.projectId) return false;
    if (conv.scope === "PROJECT_OWNER") {
      return (
        conv.project.ownerId === conv.mentorId &&
        conv.project.members.length > 0
      );
    }
    if (conv.scope === "PROJECT_MENTOR") {
      const mentorHasOpenTask = conv.project.tasks.some(
        (t) =>
          t.mentorId === conv.mentorId &&
          (OPEN_TASK_STATUSES as readonly string[]).includes(t.status)
      );
      const callerIsAssignee = conv.project.tasks.some(
        (t) => t.assigneeId === authenticatedUserId
      );
      return mentorHasOpenTask && callerIsAssignee;
    }
    return false;
  });
}

/**
 * Builds the unified GET /api/chat payload for Mentee, Mentor, Owner, and Direct threads.
 * Preserves existing mentee-to-mentor task-based behavior while extending owner and mentor views.
 */
export async function getInitialChatPayload(
  authenticatedUserId: string,
  requestedMentorId?: string | null
): Promise<InitialChatDataDTO> {
  const currentUser = await prisma.user.findUnique({
    where: { id: authenticatedUserId },
    select: { id: true, name: true, image: true },
  });

  if (!currentUser) {
    throw new UnauthorizedError("User account not found.");
  }

  if (requestedMentorId) {
    await verifyOpenSharedTaskEligibility(authenticatedUserId, requestedMentorId);
  }

  let menteeData;
  let ownerData;
  let mentorData;
  let directCandidates;

  try {
    [menteeData, ownerData, mentorData, directCandidates] = await Promise.all([
      loadMenteeSectionData(authenticatedUserId, requestedMentorId),
      loadOwnerSectionData(authenticatedUserId),
      loadMentorSectionData(authenticatedUserId),
      loadDirectParticipantConversations(authenticatedUserId),
    ]);
  } catch (error) {
    if (isMissingChatSchemaError(error)) {
      console.warn(
        "Chat schema tables/columns are missing in the current database. Returning empty workspace."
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
        ownerProjects: [],
        mentorProjects: [],
        directConversations: [],
      };
    }
    throw error;
  }

  // Collect all unique conversation IDs for two batched queries (messages + unread counts)
  const allConvIds = new Set<string>();
  for (const conv of menteeData.conversationByMentor.values()) allConvIds.add(conv.id);
  for (const conv of ownerData.convByProjectMember.values()) allConvIds.add(conv.id);
  for (const conv of mentorData.projectMentorByKey.values()) allConvIds.add(conv.id);
  for (const conv of mentorData.sharedMentorByAssignee.values()) allConvIds.add(conv.id);
  for (const conv of directCandidates) allConvIds.add(conv.id);

  const uniqueConvIds = Array.from(allConvIds);
  const [messagesByConv, unreadByConv] = await Promise.all([
    fetchLatestMessagesByConversation(uniqueConvIds),
    fetchUnreadCountsByConversation(uniqueConvIds, authenticatedUserId),
  ]);

  const onlineUserIds = getOnlineUserIds();

  // Assemble Mentee tabs
  const mentors: ChatMentorTabDTO[] = menteeData.targetMentorIds.map((mentorId) => {
    const mentor = menteeData.mentorMap.get(mentorId)!;
    const conv = menteeData.conversationByMentor.get(mentorId) ?? null;

    return {
      id: mentor.id,
      name: mentor.name,
      image: mentor.image,
      isOnline: onlineUserIds.has(mentor.id),
      unreadCount: conv ? unreadByConv.get(conv.id) ?? 0 : 0,
      conversation: conv
        ? {
            id: conv.id,
            scope: "MENTEE_MENTOR",
            projectId: null,
            lastMessageAt: conv.lastMessageAt ? conv.lastMessageAt.toISOString() : null,
          }
        : null,
      messages: conv ? messagesByConv.get(conv.id) ?? [] : [],
    };
  });

  // Assemble Owner projects & members
  const ownerProjects: ChatOwnerProjectDTO[] = ownerData.ownedProjects.map((project) => ({
    id: project.id,
    name: project.name,
    slug: project.slug,
    members: project.members.map((member) => {
      const conv = ownerData.convByProjectMember.get(`${project.id}:${member.user.id}`) ?? null;
      return {
        id: member.user.id,
        name: member.user.name,
        image: member.user.image ?? null,
        roleLabel: member.role,
        scope: "PROJECT_OWNER",
        projectId: project.id,
        projectName: project.name,
        isOnline: onlineUserIds.has(member.user.id),
        unreadCount: conv ? unreadByConv.get(conv.id) ?? 0 : 0,
        conversation: conv
          ? {
              id: conv.id,
              scope: "PROJECT_OWNER",
              projectId: project.id,
              lastMessageAt: conv.lastMessageAt ? conv.lastMessageAt.toISOString() : null,
            }
          : null,
        messages: conv ? messagesByConv.get(conv.id) ?? [] : [],
      };
    }),
  }));

  // Assemble Mentor projects & every assignee in each project (not filtered by shared task)
  const mentorProjects: ChatMentorProjectDTO[] = mentorData.mentoredProjects.map((project) => {
    const assigneeMap = new Map<
      string,
      {
        id: string;
        name: string;
        image: string | null;
        tasks: Array<{ id: string; title: string; status: string; isSharedWithCaller: boolean }>;
        hasSharedOpenTask: boolean;
      }
    >();

    const sidebarTasks: ChatSidebarTaskDTO[] = [];

    for (const task of project.tasks) {
      sidebarTasks.push({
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
        mentor: task.mentor
          ? {
              id: task.mentor.id,
              name: task.mentor.name,
              image: task.mentor.image ?? null,
            }
          : null,
      });

      if (!task.assignee || task.assignee.id === authenticatedUserId) continue;

      const isShared = task.mentorId === authenticatedUserId;
      const isOpen = (OPEN_TASK_STATUSES as readonly string[]).includes(task.status);

      let entry = assigneeMap.get(task.assignee.id);
      if (!entry) {
        entry = {
          id: task.assignee.id,
          name: task.assignee.name,
          image: task.assignee.image ?? null,
          tasks: [],
          hasSharedOpenTask: false,
        };
        assigneeMap.set(task.assignee.id, entry);
      }

      entry.tasks.push({
        id: task.id,
        title: task.title,
        status: task.status,
        isSharedWithCaller: isShared,
      });

      if (isShared && isOpen) {
        entry.hasSharedOpenTask = true;
      }
    }

    const assignees: ChatParticipantConversationDTO[] = Array.from(
      assigneeMap.values()
    ).map((entry) => {
      const projectScopedConv =
        mentorData.projectMentorByKey.get(`${project.id}:${entry.id}`) ?? null;
      const sharedConv = entry.hasSharedOpenTask
        ? mentorData.sharedMentorByAssignee.get(entry.id) ?? null
        : null;
      const conv = projectScopedConv ?? sharedConv;
      const resolvedScope = projectScopedConv
        ? "PROJECT_MENTOR"
        : entry.hasSharedOpenTask
        ? "MENTEE_MENTOR"
        : "PROJECT_MENTOR";

      return {
        id: entry.id,
        name: entry.name,
        image: entry.image,
        roleLabel: entry.hasSharedOpenTask ? "Assigned Mentee" : "Project Assignee",
        scope: resolvedScope,
        projectId: resolvedScope === "MENTEE_MENTOR" ? null : project.id,
        projectName: project.name,
        isOnline: onlineUserIds.has(entry.id),
        unreadCount: conv ? unreadByConv.get(conv.id) ?? 0 : 0,
        conversation: conv
          ? {
              id: conv.id,
              scope: normalizeChatScope(conv.scope),
              projectId: conv.projectId,
              lastMessageAt: conv.lastMessageAt ? conv.lastMessageAt.toISOString() : null,
            }
          : null,
        messages: conv ? messagesByConv.get(conv.id) ?? [] : [],
        assignedTasks: entry.tasks,
      };
    });

    return {
      id: project.id,
      name: project.name,
      slug: project.slug,
      assignees,
      tasks: sidebarTasks,
    };
  });

  // Assemble incoming/direct PROJECT_OWNER & PROJECT_MENTOR threads where caller is member/assignee
  const directConversations: ChatParticipantConversationDTO[] = directCandidates.map((conv) => {
    const scope = normalizeChatScope(conv.scope);
    return {
      id: conv.mentor.id,
      name: conv.mentor.name,
      image: conv.mentor.image ?? null,
      roleLabel: scope === "PROJECT_OWNER" ? "Project Owner" : "Project Mentor",
      scope,
      projectId: conv.projectId,
      projectName: conv.project?.name ?? null,
      isOnline: onlineUserIds.has(conv.mentor.id),
      unreadCount: unreadByConv.get(conv.id) ?? 0,
      conversation: {
        id: conv.id,
        scope,
        projectId: conv.projectId,
        lastMessageAt: conv.lastMessageAt ? conv.lastMessageAt.toISOString() : null,
      },
      messages: messagesByConv.get(conv.id) ?? [],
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
    projects: menteeData.projects,
    ownerProjects,
    mentorProjects,
    directConversations,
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
