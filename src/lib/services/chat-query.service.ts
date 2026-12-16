import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BadRequestError, ForbiddenError, UnauthorizedError } from "@/lib/errors";
import {
  authorizeConversationAccess,
  isMissingChatSchemaError,
  normalizeChatScope,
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
  ChatUserSummary,
  InitialChatDataDTO,
  OPEN_TASK_STATUSES,
} from "@/lib/services/chat-types";

interface LatestMessageWithUnreadRow {
  id: string;
  clientMessageId: string | null;
  conversationId: string;
  senderId: string;
  content: string;
  type: string;
  projectId: string | null;
  taskId: string | null;
  readAt: Date | null;
  createdAt: Date;
  unreadCount: number;
}

interface ConversationBrief {
  id: string;
  mentorId: string;
  menteeId: string;
  projectId: string | null;
  scope: string;
  lastMessageAt: Date | null;
}

const INITIAL_MESSAGE_LIMIT = 20;

function toSidebarTask(task: {
  id: string;
  title: string;
  description: string;
  status: string;
  projectId: string;
  assignee: { id: string; name: string; image: string | null } | null;
  mentor: { id: string; name: string; image: string | null } | null;
}): ChatSidebarTaskDTO {
  return {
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
  };
}

function toMessageDTO(row: {
  id: string;
  clientMessageId?: string | null;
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
    clientMessageId: row.clientMessageId ?? null,
    conversationId: row.conversationId,
    senderId: row.senderId,
    content: row.content,
    type: row.type,
    projectId: row.projectId,
    taskId: row.taskId,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    status: "sent",
  };
}

/**
 * Fetches latest 10 non-deleted messages and total unread counts across all
 * conversations belonging to `viewerId` in one combined SQL query.
 */
async function fetchLatestMessagesAndUnreadsForUser(
  viewerId: string
): Promise<{
  messagesByConv: Map<string, ChatMessageDTO[]>;
  unreadByConv: Map<string, number>;
}> {
  const messagesByConv = new Map<string, ChatMessageDTO[]>();
  const unreadByConv = new Map<string, number>();

  try {
    const rows = await prisma.$queryRaw<LatestMessageWithUnreadRow[]>`
      WITH user_convs AS (
        SELECT "id"
        FROM "Conversation"
        WHERE "mentorId" = ${viewerId} OR "menteeId" = ${viewerId}
      ),
      msg_base AS (
        SELECT
          m."id",
          m."clientMessageId",
          m."conversationId",
          m."senderId",
          m."content",
          m."type",
          m."projectId",
          m."taskId",
          m."readAt",
          m."createdAt",
          ROW_NUMBER() OVER (
            PARTITION BY m."conversationId"
            ORDER BY m."createdAt" DESC, m."id" DESC
          ) AS rn,
          COUNT(*) FILTER (WHERE m."senderId" <> ${viewerId} AND m."readAt" IS NULL)
            OVER (PARTITION BY m."conversationId")::int AS "unreadCount"
        FROM "ChatMessage" m
        INNER JOIN user_convs c ON c."id" = m."conversationId"
        WHERE m."deletedAt" IS NULL
      )
      SELECT
        "id", "clientMessageId", "conversationId", "senderId", "content", "type",
        "projectId", "taskId", "readAt", "createdAt", "unreadCount"
      FROM msg_base
      WHERE rn <= ${INITIAL_MESSAGE_LIMIT}
      ORDER BY "createdAt" ASC, "id" ASC
    `;

    for (const row of rows) {
      const list = messagesByConv.get(row.conversationId) ?? [];
      list.push(toMessageDTO(row));
      messagesByConv.set(row.conversationId, list);
      if (!unreadByConv.has(row.conversationId)) {
        unreadByConv.set(row.conversationId, row.unreadCount);
      }
    }
  } catch (error) {
    if (!isMissingChatSchemaError(error)) {
      throw error;
    }
  }

  return { messagesByConv, unreadByConv };
}

/**
 * Builds the unified GET /api/chat payload for Mentee, Mentor, Owner, and Direct threads
 * using a single parallel batch of queries instead of sequential section waterfalls.
 */
export async function getInitialChatPayload(
  authenticatedUserId: string,
  requestedMentorId?: string | null,
  sessionUser?: ChatUserSummary | null
): Promise<InitialChatDataDTO> {
  if (requestedMentorId && requestedMentorId === authenticatedUserId) {
    throw new ForbiddenError("Cannot open a mentor conversation with yourself.");
  }

  let currentUser: ChatUserSummary | null = sessionUser ?? null;
  let openTasks: Array<{
    id: string;
    title: string;
    description: string;
    status: string;
    projectId: string;
    project: { id: string; name: string };
    assignee: { id: string; name: string; image: string | null } | null;
    mentor: { id: string; name: string; image: string | null } | null;
  }> = [];
  let myProjects: Array<{
    id: string;
    name: string;
    slug: string;
    ownerId: string;
    members: Array<{
      role: string;
      user: { id: string; name: string; image: string | null };
    }>;
    tasks: Array<{
      id: string;
      title: string;
      description: string;
      status: string;
      projectId: string;
      assigneeId: string | null;
      mentorId: string | null;
      assignee: { id: string; name: string; image: string | null } | null;
      mentor: { id: string; name: string; image: string | null } | null;
    }>;
  }> = [];
  let allUserConversations: Array<
    ConversationBrief & {
      mentor: { id: string; name: string; image: string | null };
      project: {
        id: string;
        name: string;
        archivedAt: Date | null;
        ownerId: string;
        members: Array<{ role: string }>;
        tasks: Array<{
          assigneeId: string | null;
          mentorId: string | null;
          status: string;
        }>;
      } | null;
    }
  > = [];
  let messageData: {
    messagesByConv: Map<string, ChatMessageDTO[]>;
    unreadByConv: Map<string, number>;
  } = {
    messagesByConv: new Map(),
    unreadByConv: new Map(),
  };

  try {
    const [fetchedUser, fetchedOpenTasks, fetchedProjects, fetchedConvs, fetchedMsgData] =
      await Promise.all([
        currentUser
          ? Promise.resolve(currentUser)
          : prisma.user.findUnique({
              where: { id: authenticatedUserId },
              select: { id: true, name: true, image: true },
            }),
        prisma.projectTask.findMany({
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
        }),
        prisma.project.findMany({
          where: {
            archivedAt: null,
            OR: [
              { ownerId: authenticatedUserId },
              {
                tasks: {
                  some: {
                    mentorId: authenticatedUserId,
                    status: { in: [...OPEN_TASK_STATUSES] },
                  },
                },
              },
            ],
          },
          select: {
            id: true,
            name: true,
            slug: true,
            ownerId: true,
            members: {
              where: { userId: { not: authenticatedUserId } },
              select: {
                role: true,
                user: { select: { id: true, name: true, image: true } },
              },
              orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            },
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
        }),
        prisma.conversation.findMany({
          where: {
            OR: [
              { mentorId: authenticatedUserId },
              { menteeId: authenticatedUserId },
            ],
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
                archivedAt: true,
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
        }),
        fetchLatestMessagesAndUnreadsForUser(authenticatedUserId),
      ]);

    currentUser = fetchedUser
      ? { id: fetchedUser.id, name: fetchedUser.name, image: fetchedUser.image ?? null }
      : null;
    openTasks = fetchedOpenTasks;
    myProjects = fetchedProjects;
    allUserConversations = fetchedConvs;
    messageData = fetchedMsgData;
  } catch (error) {
    if (isMissingChatSchemaError(error)) {
      if (!currentUser) {
        currentUser = await prisma.user.findUnique({
          where: { id: authenticatedUserId },
          select: { id: true, name: true, image: true },
        });
      }
      if (!currentUser) {
        throw new UnauthorizedError("User account not found.");
      }
      if (requestedMentorId) {
        throw new ForbiddenError("Chat is unavailable: no active shared task.");
      }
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

  if (!currentUser) {
    throw new UnauthorizedError("User account not found.");
  }

  // Group Mentee tasks & mentors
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

    projectEntry.tasks.push(toSidebarTask(task));
  }

  if (requestedMentorId && !mentorMap.has(requestedMentorId)) {
    throw new ForbiddenError("Chat is unavailable: no active shared task.");
  }

  const targetMentorIds = Array.from(mentorMap.keys());
  if (requestedMentorId && targetMentorIds.includes(requestedMentorId)) {
    targetMentorIds.sort((a, b) =>
      a === requestedMentorId ? -1 : b === requestedMentorId ? 1 : 0
    );
  }

  const ownedProjectRows = myProjects.filter(
    (p) => p.ownerId === authenticatedUserId
  );
  const mentoredProjectRows = myProjects.filter((p) =>
    p.tasks.some(
      (t) =>
        t.mentorId === authenticatedUserId &&
        (OPEN_TASK_STATUSES as readonly string[]).includes(t.status)
    )
  );

  // Partition unified conversations list in memory (zero extra DB round-trips)
  const conversationByMentor = new Map<string, ConversationBrief>();
  const convByProjectMember = new Map<string, ConversationBrief>();
  const projectMentorByKey = new Map<string, ConversationBrief>();
  const sharedMentorByAssignee = new Map<string, ConversationBrief>();
  const directCandidates: typeof allUserConversations = [];

  for (const conv of allUserConversations) {
    if (conv.scope === "MENTEE_MENTOR") {
      if (conv.menteeId === authenticatedUserId && mentorMap.has(conv.mentorId)) {
        conversationByMentor.set(conv.mentorId, conv);
      } else if (conv.mentorId === authenticatedUserId) {
        sharedMentorByAssignee.set(conv.menteeId, conv);
      }
      continue;
    }

    if (conv.scope === "PROJECT_OWNER") {
      if (conv.mentorId === authenticatedUserId && conv.projectId) {
        convByProjectMember.set(`${conv.projectId}:${conv.menteeId}`, conv);
      } else if (
        conv.menteeId === authenticatedUserId &&
        conv.project &&
        conv.projectId &&
        conv.project.archivedAt === null &&
        conv.project.ownerId === conv.mentorId &&
        conv.project.members.length > 0
      ) {
        directCandidates.push(conv);
      }
      continue;
    }

    if (conv.scope === "PROJECT_MENTOR") {
      if (conv.mentorId === authenticatedUserId && conv.projectId) {
        projectMentorByKey.set(`${conv.projectId}:${conv.menteeId}`, conv);
      } else if (
        conv.menteeId === authenticatedUserId &&
        conv.project &&
        conv.projectId &&
        conv.project.archivedAt === null
      ) {
        const mentorHasOpenTask = conv.project.tasks.some(
          (t) =>
            t.mentorId === conv.mentorId &&
            (OPEN_TASK_STATUSES as readonly string[]).includes(t.status)
        );
        const callerIsAssignee = conv.project.tasks.some(
          (t) => t.assigneeId === authenticatedUserId
        );
        if (mentorHasOpenTask && callerIsAssignee) {
          directCandidates.push(conv);
        }
      }
    }
  }

  const { messagesByConv, unreadByConv } = messageData;
  const onlineUserIds = getOnlineUserIds();

  // Assemble Mentee tabs
  const mentors: ChatMentorTabDTO[] = targetMentorIds.map((mentorId) => {
    const mentor = mentorMap.get(mentorId)!;
    const conv = conversationByMentor.get(mentorId) ?? null;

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
  const ownerProjects: ChatOwnerProjectDTO[] = ownedProjectRows.map((project) => ({
    id: project.id,
    name: project.name,
    slug: project.slug,
    members: project.members.map((member) => {
      const conv = convByProjectMember.get(`${project.id}:${member.user.id}`) ?? null;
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
    tasks: project.tasks.map(toSidebarTask),
  }));

  // Assemble Mentor projects & every assignee in each project (not filtered by shared task)
  const mentorProjects: ChatMentorProjectDTO[] = mentoredProjectRows.map((project) => {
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
      sidebarTasks.push(toSidebarTask(task));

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
        projectMentorByKey.get(`${project.id}:${entry.id}`) ?? null;
      const sharedConv = entry.hasSharedOpenTask
        ? sharedMentorByAssignee.get(entry.id) ?? null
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
    projects: Array.from(projectMap.values()),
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
  const safeLimit = Math.min(Math.max(1, limit), 50);

  const [authResult, cursorResult, pageResult] = await Promise.allSettled([
    authorizeConversationAccess(conversationId, authenticatedUserId),
    cursor
      ? prisma.chatMessage.findFirst({
          where: {
            id: cursor,
            conversationId,
            deletedAt: null,
          },
          select: { id: true },
        })
      : Promise.resolve({ id: "__none__" }),
    prisma.chatMessage.findMany({
      where: {
        conversationId,
        deletedAt: null,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: safeLimit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        clientMessageId: true,
        conversationId: true,
        senderId: true,
        content: true,
        type: true,
        projectId: true,
        taskId: true,
        readAt: true,
        createdAt: true,
      },
    }),
  ]);

  if (authResult.status === "rejected") {
    throw authResult.reason;
  }
  if (cursorResult.status === "rejected") {
    throw cursorResult.reason;
  }
  if (cursor && !cursorResult.value) {
    throw new BadRequestError("Invalid pagination cursor for this conversation.");
  }
  if (pageResult.status === "rejected") {
    throw pageResult.reason;
  }

  const fetchedDesc = pageResult.value;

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
