"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  ChatMentorProjectDTO,
  ChatMentorTabDTO,
  ChatMessageDTO,
  ChatOwnerProjectDTO,
  ChatParticipantConversationDTO,
  ChatScope,
  ChatSidebarProjectDTO,
  ChatUserSummary,
  InitialChatDataDTO,
} from "@/lib/services/chat-types";

export type SocketConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "http"
  | "disconnected"
  | "reconnecting";

export type ChatWorkspaceMode = "mentee" | "mentor" | "owner" | "direct";

export interface SelectedTaskContext {
  projectId: string;
  projectName: string;
  taskId: string;
  taskTitle: string;
  mentorId: string;
  assigneeId?: string;
}

export interface ThreadSource {
  sourceKey: string;
  id: string;
  name: string;
  image: string | null;
  roleLabel: string;
  scope: ChatScope;
  projectId: string | null;
  projectName: string | null;
  isOnline: boolean;
  unreadCount: number;
  conversation: {
    id: string;
    scope?: ChatScope;
    projectId?: string | null;
    lastMessageAt: string | null;
  } | null;
  messages: ChatMessageDTO[];
}

export interface ActiveWorkspaceThread {
  tabKey: string;
  id: string; // counterpart userId
  name: string;
  image: string | null;
  roleLabel: string;
  scope: ChatScope;
  projectId: string | null;
  projectName: string | null;
  isOnline: boolean;
  unreadCount: number;
  conversation: {
    id: string;
    scope?: ChatScope;
    projectId?: string | null;
    lastMessageAt: string | null;
  } | null;
  messages: ChatMessageDTO[];
  sources: ThreadSource[];
}

interface PaginationState {
  hasMore: boolean;
  nextCursor: string | null;
  loading: boolean;
}

interface UseMenteeChatOptions {
  currentUserId?: string | null;
  initialMentorId?: string | null;
  initialProjectId?: string | null;
  initialWorkspaceMode?: ChatWorkspaceMode | null;
}

const LOCAL_MESSAGE_LIMIT = 20;

function getChatCacheKey(userId: string): string {
  return `buildlab_chat_cache_v1:${userId}`;
}

function trimMessagesForCache(messages: ChatMessageDTO[]): ChatMessageDTO[] {
  return messages
    .filter((m) => !m.pending && !m.failed)
    .slice(-LOCAL_MESSAGE_LIMIT);
}

function readChatCache(userId: string): InitialChatDataDTO | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(getChatCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InitialChatDataDTO | null;
    if (!parsed || parsed.currentUser?.id !== userId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeChatCache(userId: string, data: InitialChatDataDTO): void {
  if (typeof window === "undefined") return;
  try {
    const compacted: InitialChatDataDTO = {
      ...data,
      mentors: data.mentors.map((m) => ({
        ...m,
        messages: trimMessagesForCache(m.messages),
      })),
      ownerProjects: data.ownerProjects.map((p) => ({
        ...p,
        members: p.members.map((member) => ({
          ...member,
          messages: trimMessagesForCache(member.messages),
        })),
      })),
      mentorProjects: data.mentorProjects.map((p) => ({
        ...p,
        assignees: p.assignees.map((assignee) => ({
          ...assignee,
          messages: trimMessagesForCache(assignee.messages),
        })),
      })),
      directConversations: data.directConversations.map((d) => ({
        ...d,
        messages: trimMessagesForCache(d.messages),
      })),
    };
    window.localStorage.setItem(
      getChatCacheKey(userId),
      JSON.stringify(compacted)
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

interface BucketItemPatch {
  isOnline?: boolean;
  unreadCount?: number;
  conversation?: {
    id: string;
    scope?: ChatScope;
    projectId?: string | null;
    lastMessageAt: string | null;
  } | null;
  scope?: ChatScope;
  projectId?: string | null;
  messages?: ChatMessageDTO[];
}

function mergeUniqueMessages(
  existing: ChatMessageDTO[],
  incoming: ChatMessageDTO[],
  position: "prepend" | "append"
): ChatMessageDTO[] {
  const seen = new Set<string>();
  const combined =
    position === "prepend"
      ? [...incoming, ...existing]
      : [...existing, ...incoming];

  const deduped: ChatMessageDTO[] = [];
  for (const msg of combined) {
    if (seen.has(msg.id)) continue;
    seen.add(msg.id);
    deduped.push(msg);
  }
  return deduped;
}

function makeContactKey(userId: string): string {
  return `contact:${userId}`;
}

function makeMenteeKey(mentorId: string): string {
  return `mentee:${mentorId}`;
}

function makeOwnerKey(projectId: string, memberId: string): string {
  return `owner:${projectId}:${memberId}`;
}

function makeMentorKey(projectId: string, assigneeId: string): string {
  return `mentor:${projectId}:${assigneeId}`;
}

function makeDirectKey(conv: ChatParticipantConversationDTO): string {
  return `direct:${conv.conversation?.id ?? `${conv.projectId ?? "global"}:${conv.id}`}`;
}

function scopeRank(scope: ChatScope): number {
  if (scope === "MENTEE_MENTOR") return 0;
  if (scope === "PROJECT_MENTOR") return 1;
  return 2;
}

function pickPrimarySource(sources: ThreadSource[]): ThreadSource {
  return [...sources].sort((a, b) => {
    const aHasConv = a.conversation?.id ? 0 : 1;
    const bHasConv = b.conversation?.id ? 0 : 1;
    if (aHasConv !== bHasConv) return aHasConv - bHasConv;

    const aTime = a.conversation?.lastMessageAt
      ? new Date(a.conversation.lastMessageAt).getTime()
      : 0;
    const bTime = b.conversation?.lastMessageAt
      ? new Date(b.conversation.lastMessageAt).getTime()
      : 0;
    if (aTime !== bTime) return bTime - aTime;

    return scopeRank(a.scope) - scopeRank(b.scope);
  })[0];
}

function resolveTargetSource(
  thread: ActiveWorkspaceThread,
  ctx: SelectedTaskContext | null,
  currentUserId?: string | null
): ThreadSource {
  const primary = pickPrimarySource(thread.sources);
  if (!ctx) return primary;

  // Caller acting as mentee for this contact
  if (ctx.mentorId === thread.id && ctx.assigneeId !== thread.id) {
    return (
      thread.sources.find((s) => s.scope === "MENTEE_MENTOR") ??
      thread.sources.find((s) => s.projectId === ctx.projectId) ??
      primary
    );
  }

  const projectMatches = thread.sources.filter(
    (s) => s.projectId === ctx.projectId
  );
  if (projectMatches.length > 0) {
    if (ctx.mentorId === currentUserId) {
      const mentorSource = projectMatches.find(
        (s) => s.scope === "PROJECT_MENTOR"
      );
      if (mentorSource) return mentorSource;
    }
    return pickPrimarySource(projectMatches);
  }

  if (ctx.mentorId === currentUserId && ctx.assigneeId === thread.id) {
    const menteeMentorSource = thread.sources.find(
      (s) => s.scope === "MENTEE_MENTOR"
    );
    if (menteeMentorSource) return menteeMentorSource;
  }

  return primary;
}

function extractHttpStatus(err: unknown): number | undefined {
  const errObj = err as {
    description?: number | { status?: number };
    context?: { status?: number };
  };
  if (typeof errObj?.description === "number") {
    return errObj.description;
  }
  return errObj?.description?.status ?? errObj?.context?.status;
}

export function useMenteeChat({
  currentUserId = null,
  initialMentorId = null,
  initialProjectId = null,
  initialWorkspaceMode = null,
}: UseMenteeChatOptions = {}) {
  const [currentUser, setCurrentUser] = useState<ChatUserSummary | null>(null);
  const [mentors, setMentors] = useState<ChatMentorTabDTO[]>([]);
  const [projects, setProjects] = useState<ChatSidebarProjectDTO[]>([]);
  const [ownerProjects, setOwnerProjects] = useState<ChatOwnerProjectDTO[]>([]);
  const [mentorProjects, setMentorProjects] = useState<ChatMentorProjectDTO[]>([]);
  const [directConversations, setDirectConversations] = useState<
    ChatParticipantConversationDTO[]
  >([]);

  const [openTabKeys, setOpenTabKeys] = useState<string[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<string | null>(null);
  const [selectedContext, setSelectedContext] =
    useState<SelectedTaskContext | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<SocketConnectionStatus>("idle");

  const [paginationByConv, setPaginationByConv] = useState<
    Record<string, PaginationState>
  >({});
  const [typingByConv, setTypingByConv] = useState<Record<string, boolean>>({});

  const socketRef = useRef<Socket | null>(null);
  const typingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>(
    {}
  );
  const activeTabKeyRef = useRef<string | null>(null);
  const allThreadsRef = useRef<ActiveWorkspaceThread[]>([]);

  // Build unified contact-deduped threads (exactly one tab per counterpart userId)
  const allThreads = useMemo<ActiveWorkspaceThread[]>(() => {
    const rawSources: ThreadSource[] = [];

    for (const m of mentors) {
      rawSources.push({
        sourceKey: makeMenteeKey(m.id),
        id: m.id,
        name: m.name,
        image: m.image,
        roleLabel: "Shared Open Task Mentor",
        scope: "MENTEE_MENTOR",
        projectId: null,
        projectName: null,
        isOnline: Boolean(m.isOnline),
        unreadCount: m.unreadCount ?? 0,
        conversation: m.conversation,
        messages: m.messages,
      });
    }

    for (const project of ownerProjects) {
      for (const member of project.members) {
        rawSources.push({
          sourceKey: makeOwnerKey(project.id, member.id),
          id: member.id,
          name: member.name,
          image: member.image,
          roleLabel: member.roleLabel,
          scope: "PROJECT_OWNER",
          projectId: project.id,
          projectName: project.name,
          isOnline: member.isOnline,
          unreadCount: member.unreadCount,
          conversation: member.conversation,
          messages: member.messages,
        });
      }
    }

    for (const project of mentorProjects) {
      for (const assignee of project.assignees) {
        rawSources.push({
          sourceKey: makeMentorKey(project.id, assignee.id),
          id: assignee.id,
          name: assignee.name,
          image: assignee.image,
          roleLabel: assignee.roleLabel,
          scope: assignee.scope,
          projectId: assignee.projectId ?? null,
          projectName: project.name,
          isOnline: assignee.isOnline,
          unreadCount: assignee.unreadCount,
          conversation: assignee.conversation,
          messages: assignee.messages,
        });
      }
    }

    for (const conv of directConversations) {
      rawSources.push({
        sourceKey: makeDirectKey(conv),
        id: conv.id,
        name: conv.name,
        image: conv.image,
        roleLabel: conv.roleLabel,
        scope: conv.scope,
        projectId: conv.projectId,
        projectName: conv.projectName,
        isOnline: conv.isOnline,
        unreadCount: conv.unreadCount,
        conversation: conv.conversation,
        messages: conv.messages,
      });
    }

    const groupedByContact = new Map<string, ThreadSource[]>();
    for (const src of rawSources) {
      const bucket = groupedByContact.get(src.id);
      if (bucket) {
        bucket.push(src);
      } else {
        groupedByContact.set(src.id, [src]);
      }
    }

    const list: ActiveWorkspaceThread[] = [];
    for (const [contactId, sources] of groupedByContact.entries()) {
      const primary = pickPrimarySource(sources);

      const seenMsgIds = new Set<string>();
      const mergedMessages: ChatMessageDTO[] = [];
      for (const src of sources) {
        for (const msg of src.messages) {
          if (seenMsgIds.has(msg.id)) continue;
          seenMsgIds.add(msg.id);
          mergedMessages.push(msg);
        }
      }
      mergedMessages.sort((a, b) => {
        const diff =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      });

      const seenConvUnreads = new Set<string>();
      let unreadCount = 0;
      for (const src of sources) {
        const key = src.conversation?.id ?? src.sourceKey;
        if (seenConvUnreads.has(key)) continue;
        seenConvUnreads.add(key);
        unreadCount += src.unreadCount;
      }

      const distinctProjects = Array.from(
        new Set(
          sources
            .map((s) => s.projectName)
            .filter((name): name is string => Boolean(name))
        )
      );
      const distinctRoles = Array.from(
        new Set(sources.map((s) => s.roleLabel).filter(Boolean))
      );

      list.push({
        tabKey: makeContactKey(contactId),
        id: contactId,
        name: primary.name,
        image: primary.image,
        roleLabel: distinctRoles.slice(0, 2).join(" / ") || primary.roleLabel,
        scope: primary.scope,
        projectId: primary.projectId,
        projectName:
          distinctProjects.length > 1
            ? distinctProjects.join(" · ")
            : distinctProjects[0] ?? null,
        isOnline: sources.some((s) => s.isOnline),
        unreadCount,
        conversation: primary.conversation,
        messages: mergedMessages,
        sources,
      });
    }

    return list;
  }, [mentors, ownerProjects, mentorProjects, directConversations]);

  useEffect(() => {
    activeTabKeyRef.current = activeTabKey;
  }, [activeTabKey]);

  useEffect(() => {
    allThreadsRef.current = allThreads;
  }, [allThreads]);

  /**
   * Shared state updater across all 4 conversation buckets (mentors, ownerProjects,
   * mentorProjects, directConversations) so presence, messages, read receipts, and
   * pagination stay synchronized without duplicated mapping loops.
   */
  const updateAllBuckets = useCallback(
    (
      matcher: (item: {
        tabKey: string;
        id: string;
        conversation: { id: string } | null;
      }) => boolean,
      updater: (item: {
        isOnline: boolean;
        unreadCount: number;
        conversation: {
          id: string;
          scope?: ChatScope;
          projectId?: string | null;
          lastMessageAt: string | null;
        } | null;
        scope?: ChatScope;
        projectId?: string | null;
        messages: ChatMessageDTO[];
      }) => BucketItemPatch
    ) => {
      const mapParticipants = (
        list: ChatParticipantConversationDTO[],
        getTabKey: (item: ChatParticipantConversationDTO) => string
      ) =>
        list.map((item) => {
          if (
            !matcher({
              tabKey: getTabKey(item),
              id: item.id,
              conversation: item.conversation,
            })
          ) {
            return item;
          }
          const patch = updater({
            isOnline: item.isOnline,
            unreadCount: item.unreadCount,
            conversation: item.conversation,
            scope: item.scope,
            projectId: item.projectId,
            messages: item.messages,
          });
          return { ...item, ...patch };
        });

      setMentors((prev) =>
        prev.map((m) => {
          if (
            !matcher({
              tabKey: makeMenteeKey(m.id),
              id: m.id,
              conversation: m.conversation,
            })
          ) {
            return m;
          }
          const patch = updater({
            isOnline: Boolean(m.isOnline),
            unreadCount: m.unreadCount ?? 0,
            conversation: m.conversation,
            messages: m.messages,
          });
          return {
            ...m,
            ...(patch.isOnline !== undefined ? { isOnline: patch.isOnline } : {}),
            ...(patch.unreadCount !== undefined
              ? { unreadCount: patch.unreadCount }
              : {}),
            ...(patch.conversation !== undefined
              ? { conversation: patch.conversation }
              : {}),
            ...(patch.messages !== undefined ? { messages: patch.messages } : {}),
          };
        })
      );

      setOwnerProjects((prev) =>
        prev.map((p) => ({
          ...p,
          members: mapParticipants(p.members, (m) => makeOwnerKey(p.id, m.id)),
        }))
      );

      setMentorProjects((prev) =>
        prev.map((p) => ({
          ...p,
          assignees: mapParticipants(p.assignees, (a) => makeMentorKey(p.id, a.id)),
        }))
      );

      setDirectConversations((prev) => mapParticipants(prev, makeDirectKey));
    },
    []
  );

  const applyInitialData = useCallback(
    (data: InitialChatDataDTO) => {
      const mergePendingTail = (
        prevMessages: ChatMessageDTO[],
        serverMessages: ChatMessageDTO[]
      ): ChatMessageDTO[] => {
        const unsent = prevMessages.filter((m) => m.pending || m.failed);
        return unsent.length > 0
          ? [...serverMessages, ...unsent]
          : serverMessages;
      };

      setCurrentUser(data.currentUser);
      setMentors((prev) => {
        const prevMap = new Map(prev.map((m) => [m.id, m.messages]));
        return (data.mentors ?? []).map((m) => ({
          ...m,
          messages: mergePendingTail(prevMap.get(m.id) ?? [], m.messages),
        }));
      });
      setProjects(data.projects ?? []);
      setOwnerProjects((prev) => {
        const prevMap = new Map(
          prev.flatMap((p) =>
            p.members.map((m) => [`${p.id}:${m.id}`, m.messages] as const)
          )
        );
        return (data.ownerProjects ?? []).map((p) => ({
          ...p,
          members: p.members.map((m) => ({
            ...m,
            messages: mergePendingTail(
              prevMap.get(`${p.id}:${m.id}`) ?? [],
              m.messages
            ),
          })),
        }));
      });
      setMentorProjects((prev) => {
        const prevMap = new Map(
          prev.flatMap((p) =>
            p.assignees.map((a) => [`${p.id}:${a.id}`, a.messages] as const)
          )
        );
        return (data.mentorProjects ?? []).map((p) => ({
          ...p,
          assignees: p.assignees.map((a) => ({
            ...a,
            messages: mergePendingTail(
              prevMap.get(`${p.id}:${a.id}`) ?? [],
              a.messages
            ),
          })),
        }));
      });
      setDirectConversations((prev) => {
        const prevMap = new Map(
          prev.map((d) => [makeDirectKey(d), d.messages] as const)
        );
        return (data.directConversations ?? []).map((d) => ({
          ...d,
          messages: mergePendingTail(
            prevMap.get(makeDirectKey(d)) ?? [],
            d.messages
          ),
        }));
      });

      const allKeys = Array.from(
        new Set([
          ...(data.mentors ?? []).map((m) => makeContactKey(m.id)),
          ...(data.ownerProjects ?? []).flatMap((p) =>
            p.members.map((m) => makeContactKey(m.id))
          ),
          ...(data.mentorProjects ?? []).flatMap((p) =>
            p.assignees.map((a) => makeContactKey(a.id))
          ),
          ...(data.directConversations ?? []).map((c) => makeContactKey(c.id)),
        ])
      );
      const validKeys = new Set(allKeys);

      setOpenTabKeys((prev) => {
        const preserved = prev.filter((k) => validKeys.has(k));
        return preserved.length > 0 ? preserved : allKeys;
      });

      let nextActive: string | null = null;
      if (data.selectedMentorId) {
        nextActive = makeContactKey(data.selectedMentorId);
      } else if (initialWorkspaceMode === "owner") {
        const proj = initialProjectId
          ? (data.ownerProjects ?? []).find((p) => p.id === initialProjectId)
          : data.ownerProjects?.[0];
        if (proj?.members[0]) {
          nextActive = makeContactKey(proj.members[0].id);
        }
      } else if (initialWorkspaceMode === "mentor") {
        const proj = initialProjectId
          ? (data.mentorProjects ?? []).find((p) => p.id === initialProjectId)
          : data.mentorProjects?.[0];
        if (proj?.assignees[0]) {
          nextActive = makeContactKey(proj.assignees[0].id);
        }
      } else if (initialWorkspaceMode === "direct") {
        const firstDirect = data.directConversations?.[0];
        nextActive = firstDirect ? makeContactKey(firstDirect.id) : null;
      }

      if (!nextActive && initialProjectId) {
        const matchingProject = (data.projects ?? []).find(
          (p) => p.id === initialProjectId
        );
        const firstTask = matchingProject?.tasks[0];
        if (matchingProject && firstTask?.mentor) {
          nextActive = makeContactKey(firstTask.mentor.id);
          setSelectedContext({
            projectId: matchingProject.id,
            projectName: matchingProject.name,
            taskId: firstTask.id,
            taskTitle: firstTask.title,
            mentorId: firstTask.mentor.id,
          });
        } else {
          const mentorProj = (data.mentorProjects ?? []).find(
            (p) => p.id === initialProjectId
          );
          if (mentorProj?.assignees[0]) {
            nextActive = makeContactKey(mentorProj.assignees[0].id);
          } else {
            const ownerProj = (data.ownerProjects ?? []).find(
              (p) => p.id === initialProjectId
            );
            if (ownerProj?.members[0]) {
              nextActive = makeContactKey(ownerProj.members[0].id);
            }
          }
        }
      }

      nextActive = nextActive ?? allKeys[0] ?? null;

      setActiveTabKey((prev) => (prev && validKeys.has(prev) ? prev : nextActive));

      setPaginationByConv((prev) => {
        const next: Record<string, PaginationState> = {};
        const register = (
          conv: { id: string } | null,
          messages: ChatMessageDTO[]
        ) => {
          if (!conv?.id) return;
          next[conv.id] = prev[conv.id] ?? {
            hasMore: messages.length >= LOCAL_MESSAGE_LIMIT,
            nextCursor: messages[0]?.id ?? null,
            loading: false,
          };
        };

        for (const m of data.mentors ?? []) register(m.conversation, m.messages);
        for (const p of data.ownerProjects ?? []) {
          for (const member of p.members) register(member.conversation, member.messages);
        }
        for (const p of data.mentorProjects ?? []) {
          for (const a of p.assignees) register(a.conversation, a.messages);
        }
        for (const d of data.directConversations ?? []) {
          register(d.conversation, d.messages);
        }
        return next;
      });
    },
    [initialProjectId, initialWorkspaceMode]
  );

  const fetchChatData = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!silent) {
        setLoading(true);
        setLoadError(null);
        setChatError(null);
      }
      try {
        const qs = initialMentorId
          ? `?mentor=${encodeURIComponent(initialMentorId)}`
          : "";
        const res = await fetch(`/api/chat${qs}`, { cache: "no-store" });
        const payload = await res.json().catch(() => null);

        if (!res.ok || !payload?.success) {
          if (!silent) {
            const msg =
              payload?.message ||
              payload?.error ||
              "Unable to load chat workspace.";
            setLoadError(msg);
          }
          return;
        }

        applyInitialData(payload.data as InitialChatDataDTO);
      } catch {
        if (!silent) {
          setLoadError("Network error while loading chat workspace.");
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [initialMentorId, applyInitialData]
  );

  const fetchInitialChat = useCallback(() => {
    return fetchChatData({ silent: false });
  }, [fetchChatData]);

  useEffect(() => {
    let hadCache = false;
    if (currentUserId && !initialMentorId) {
      const cached = readChatCache(currentUserId);
      const hasCachedConversations = Boolean(
        cached &&
          (cached.mentors.length > 0 ||
            cached.ownerProjects.some((p) => p.members.length > 0) ||
            cached.mentorProjects.some((p) => p.assignees.length > 0) ||
            cached.directConversations.length > 0)
      );
      if (cached && hasCachedConversations) {
        hadCache = true;
        applyInitialData(cached);
        setLoading(false);
      }
    }
    void fetchChatData({ silent: hadCache });
  }, [currentUserId, initialMentorId, applyInitialData, fetchChatData]);

  // Persist a compact local copy (latest 20 messages per conversation) for instant next render
  useEffect(() => {
    if (!currentUser?.id) return;
    writeChatCache(currentUser.id, {
      currentUser,
      selectedMentorId: null,
      mentors,
      projects,
      ownerProjects,
      mentorProjects,
      directConversations,
    });
  }, [
    currentUser,
    mentors,
    projects,
    ownerProjects,
    mentorProjects,
    directConversations,
  ]);

  const attachConversationToState = useCallback(
    (
      tabKey: string,
      convId: string,
      scope: ChatScope,
      projectId: string | null,
      lastMessageAt: string | null
    ) => {
      updateAllBuckets(
        (item) => item.tabKey === tabKey && !item.conversation,
        () => ({
          scope,
          projectId,
          conversation: { id: convId, scope, projectId, lastMessageAt },
        })
      );
    },
    [updateAllBuckets]
  );

  const openThreadConversation = useCallback(
    async (thread: ThreadSource | ActiveWorkspaceThread): Promise<string | null> => {
      const targetKey = "sourceKey" in thread ? thread.sourceKey : thread.tabKey;
      const payload =
        thread.scope === "PROJECT_OWNER"
          ? {
              scope: "PROJECT_OWNER" as const,
              projectId: thread.projectId ?? undefined,
              targetUserId: thread.id,
            }
          : thread.scope === "PROJECT_MENTOR"
          ? {
              scope: "PROJECT_MENTOR" as const,
              projectId: thread.projectId ?? undefined,
              targetUserId: thread.id,
            }
          : {
              mentorId: thread.id,
            };

      const socket = socketRef.current;
      if (socket && socket.connected) {
        return new Promise((resolve) => {
          socket.emit(
            "conversation:open",
            payload,
            (ack?: {
              ok: boolean;
              data?: {
                conversationId: string;
                scope?: ChatScope;
                projectId?: string | null;
                lastMessageAt: string | null;
              };
              error?: string;
            }) => {
              if (!ack?.ok || !ack.data?.conversationId) {
                if (ack?.error) {
                  setChatError(ack.error);
                }
                resolve(null);
                return;
              }

              const convId = ack.data.conversationId;
              attachConversationToState(
                targetKey,
                convId,
                ack.data.scope ?? thread.scope,
                ack.data.projectId ?? thread.projectId,
                ack.data.lastMessageAt ?? null
              );
              resolve(convId);
            }
          );
        });
      }

      // HTTP fallback when custom Socket.IO server is unavailable (plain next dev)
      try {
        const res = await fetch("/api/chat/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.success || !body?.data?.id) {
          if (body?.message || body?.error) {
            setChatError(body.message || body.error);
          }
          return null;
        }

        const convId = body.data.id as string;
        attachConversationToState(
          targetKey,
          convId,
          (body.data.scope as ChatScope | undefined) ?? thread.scope,
          (body.data.projectId as string | null | undefined) ?? thread.projectId,
          (body.data.lastMessageAt as string | null | undefined) ?? null
        );
        return convId;
      } catch {
        return null;
      }
    },
    [attachConversationToState]
  );

  const emitReadReceipt = useCallback((conversationId: string) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    socket.emit("message:read", { conversationId });
  }, []);

  const hasAnyEligibleWorkspace =
    !loading &&
    !loadError &&
    (mentors.length > 0 ||
      ownerProjects.some((p) => p.members.length > 0) ||
      mentorProjects.some((p) => p.assignees.length > 0) ||
      directConversations.length > 0);

  // Single Socket.IO connection shared across Owner, Mentor, Mentee, and Direct workspaces
  useEffect(() => {
    if (!hasAnyEligibleWorkspace) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConnectionStatus("idle");
      return;
    }

    setConnectionStatus("connecting");
    const socket = io({
      path: "/socket.io",
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 3,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 8000,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnectionStatus("connected");
      setChatError(null);
      const current = allThreadsRef.current.find(
        (t) => t.tabKey === activeTabKeyRef.current
      );
      if (current) {
        const toJoin = current.sources.filter((s) => Boolean(s.conversation?.id));
        const targets = toJoin.length > 0 ? toJoin : [pickPrimarySource(current.sources)];
        for (const src of targets) {
          void openThreadConversation(src);
        }
      }
    });

    socket.on("disconnect", () => {
      setConnectionStatus("disconnected");
    });

    socket.io.on("reconnect_attempt", () => {
      setConnectionStatus("reconnecting");
    });

    socket.on("connect_error", (err) => {
      // Only fall back to HTTP mode on confirmed HTTP 404 (custom server.ts not mounted)
      if (extractHttpStatus(err) === 404) {
        socket.disconnect();
        setConnectionStatus("http");
        setChatError(null);
        return;
      }

      setConnectionStatus("disconnected");
      setChatError(
        err?.message || "Real-time connection could not be established."
      );
    });

    socket.io.on("reconnect_failed", () => {
      setConnectionStatus("disconnected");
      setChatError("Real-time connection lost. Retry to reconnect.");
    });

    socket.on(
      "user:presence",
      (payload: { userId: string; isOnline: boolean }) => {
        updateAllBuckets(
          (item) => item.id === payload.userId,
          (item) => ({
            isOnline: payload.isOnline,
            ...(payload.isOnline
              ? {
                  messages: item.messages.map((m) =>
                    !m.pending && !m.failed && !m.delivered
                      ? { ...m, delivered: true }
                      : m
                  ),
                }
              : {}),
          })
        );
      }
    );

    socket.on("message:received", (incoming: ChatMessageDTO) => {
      const convId = incoming.conversationId;
      if (!convId) return;

      const matchedExisting = allThreadsRef.current.some((t) =>
        t.sources.some((s) => s.conversation?.id === convId)
      );

      if (!matchedExisting) {
        // Newly initiated incoming conversation (e.g. Owner/Mentor started thread)
        void fetchChatData({ silent: true });
        return;
      }

      const activeThreadNow = allThreadsRef.current.find(
        (t) => t.tabKey === activeTabKeyRef.current
      );
      const isViewingConv =
        activeThreadNow?.sources.some((s) => s.conversation?.id === convId) ??
        false;
      const isFromPeer = currentUser?.id
        ? incoming.senderId !== currentUser.id
        : true;

      updateAllBuckets(
        (item) => item.conversation?.id === convId,
        (item) => {
          const alreadyHad = item.messages.some((msg) => msg.id === incoming.id);
          let nextMessages = item.messages;
          if (!alreadyHad) {
            if (!isFromPeer) {
              const incomingWithDelivery: ChatMessageDTO = {
                ...incoming,
                delivered: incoming.delivered || item.isOnline,
              };
              const pendingIdx = item.messages.findIndex(
                (msg) =>
                  msg.pending &&
                  msg.senderId === incoming.senderId &&
                  msg.content === incoming.content
              );
              if (pendingIdx !== -1) {
                nextMessages = item.messages.map((msg, idx) =>
                  idx === pendingIdx ? incomingWithDelivery : msg
                );
              } else {
                nextMessages = mergeUniqueMessages(
                  item.messages,
                  [incomingWithDelivery],
                  "append"
                );
              }
            } else {
              nextMessages = mergeUniqueMessages(item.messages, [incoming], "append");
            }
          }
          return {
            unreadCount:
              !isViewingConv && isFromPeer && !alreadyHad
                ? item.unreadCount + 1
                : isViewingConv
                ? 0
                : item.unreadCount,
            conversation: item.conversation
              ? { ...item.conversation, lastMessageAt: incoming.createdAt }
              : null,
            messages: nextMessages,
          };
        }
      );

      setTypingByConv((prev) =>
        prev[convId] ? { ...prev, [convId]: false } : prev
      );

      if (isViewingConv && isFromPeer) {
        emitReadReceipt(convId);
      }
    });

    socket.on(
      "message:read",
      (receipt: {
        conversationId: string;
        readerId: string;
        readAt: string;
        messageIds?: string[];
      }) => {
        updateAllBuckets(
          (item) => item.conversation?.id === receipt.conversationId,
          (item) => ({
            unreadCount:
              currentUser?.id && receipt.readerId === currentUser.id
                ? 0
                : item.unreadCount,
            messages: item.messages.map((msg) => {
              if (msg.senderId === receipt.readerId || msg.readAt) return msg;
              if (
                receipt.messageIds &&
                receipt.messageIds.length > 0 &&
                !receipt.messageIds.includes(msg.id)
              ) {
                return msg;
              }
              return { ...msg, readAt: receipt.readAt };
            }),
          })
        );
      }
    );

    socket.on(
      "user:typing",
      (payload: {
        conversationId: string;
        userId: string;
        isTyping: boolean;
      }) => {
        const convId = payload.conversationId;
        if (typingTimersRef.current[convId]) {
          clearTimeout(typingTimersRef.current[convId]);
        }

        setTypingByConv((prev) => ({ ...prev, [convId]: payload.isTyping }));

        if (payload.isTyping) {
          typingTimersRef.current[convId] = setTimeout(() => {
            setTypingByConv((prev) => ({ ...prev, [convId]: false }));
          }, 4000);
        }
      }
    );

    socket.on("message:error", (payload: { message?: string }) => {
      if (payload?.message) {
        setChatError(payload.message);
      }
    });

    return () => {
      Object.values(typingTimersRef.current).forEach(clearTimeout);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [
    hasAnyEligibleWorkspace,
    emitReadReceipt,
    openThreadConversation,
    updateAllBuckets,
    fetchChatData,
    currentUser?.id,
  ]);

  // Lightweight polling & focus sync only when running in plain HTTP mode
  useEffect(() => {
    if (connectionStatus !== "http") return;

    const handleFocus = () => {
      void fetchChatData({ silent: true });
    };
    window.addEventListener("focus", handleFocus);

    const timer = setInterval(() => {
      if (!document.hidden) {
        void fetchChatData({ silent: true });
      }
    }, 15_000);

    return () => {
      window.removeEventListener("focus", handleFocus);
      clearInterval(timer);
    };
  }, [connectionStatus, fetchChatData]);

  const activeThread = useMemo(
    () => allThreads.find((t) => t.tabKey === activeTabKey) ?? null,
    [allThreads, activeTabKey]
  );

  // Join active conversation room(s) ONCE per tab/connection transition (not on every message)
  useEffect(() => {
    if (!activeTabKey || connectionStatus !== "connected" || !currentUser?.id) {
      return;
    }

    const thread = allThreadsRef.current.find((t) => t.tabKey === activeTabKey);
    if (!thread) return;

    const existingSources = thread.sources.filter((s) =>
      Boolean(s.conversation?.id)
    );
    const targets =
      existingSources.length > 0
        ? existingSources
        : [pickPrimarySource(thread.sources)];

    for (const src of targets) {
      void openThreadConversation(src).then((convId) => {
        if (!convId) return;
        const hasUnreadFromPeer =
          src.unreadCount > 0 ||
          src.messages.some(
            (m) => m.senderId !== currentUser.id && !m.readAt
          );
        if (hasUnreadFromPeer) {
          emitReadReceipt(convId);
        }
      });
    }
  }, [
    activeTabKey,
    connectionStatus,
    currentUser?.id,
    emitReadReceipt,
    openThreadConversation,
  ]);

  const openTabs = useMemo(
    () =>
      openTabKeys
        .map((key) => allThreads.find((t) => t.tabKey === key))
        .filter((t): t is ActiveWorkspaceThread => Boolean(t)),
    [openTabKeys, allThreads]
  );

  const closedThreads = useMemo(
    () => allThreads.filter((t) => !openTabKeys.includes(t.tabKey)),
    [allThreads, openTabKeys]
  );

  const selectThreadTab = useCallback((tabKey: string) => {
    setChatError(null);
    setOpenTabKeys((prev) =>
      prev.includes(tabKey) ? prev : [...prev, tabKey]
    );
    setActiveTabKey(tabKey);

    setSelectedContext((prev) => {
      if (!prev) return null;
      const contactId = tabKey.replace(/^contact:/, "");
      if (prev.mentorId === contactId || prev.assigneeId === contactId) {
        return prev;
      }
      return null;
    });
  }, []);

  const closeThreadTab = useCallback(
    (tabKey: string) => {
      setOpenTabKeys((prev) => {
        const next = prev.filter((k) => k !== tabKey);
        if (activeTabKey === tabKey) {
          setActiveTabKey(next[0] ?? null);
          setSelectedContext(null);
        }
        return next;
      });
    },
    [activeTabKey]
  );

  const selectTaskContext = useCallback(
    (task: SelectedTaskContext | null) => {
      if (!task) {
        setSelectedContext(null);
        return;
      }

      if (
        selectedContext?.taskId === task.taskId &&
        selectedContext?.projectId === task.projectId &&
        selectedContext?.assigneeId === task.assigneeId
      ) {
        setSelectedContext(null);
        return;
      }

      setChatError(null);
      setSelectedContext(task);

      if (!activeTabKey) {
        const peerId =
          task.assigneeId && task.assigneeId !== currentUser?.id
            ? task.assigneeId
            : task.mentorId;
        const targetKey = makeContactKey(peerId);

        setOpenTabKeys((prev) =>
          prev.includes(targetKey) ? prev : [...prev, targetKey]
        );
        setActiveTabKey(targetKey);
      }
    },
    [activeTabKey, currentUser?.id, selectedContext]
  );

  const loadOlderMessages = useCallback(async () => {
    if (!activeThread) return;

    const paginatedSource =
      activeThread.sources.find((s) => {
        const cid = s.conversation?.id;
        if (!cid) return false;
        const p = paginationByConv[cid];
        return !p?.loading && p?.hasMore !== false;
      }) ?? activeThread.sources.find((s) => Boolean(s.conversation?.id));

    const convId = paginatedSource?.conversation?.id;
    if (!convId) return;

    const currentPagination = paginationByConv[convId];
    if (currentPagination?.loading || currentPagination?.hasMore === false) {
      return;
    }

    const oldestId = paginatedSource.messages[0]?.id;
    setPaginationByConv((prev) => ({
      ...prev,
      [convId]: {
        hasMore: prev[convId]?.hasMore ?? true,
        nextCursor: oldestId ?? null,
        loading: true,
      },
    }));

    try {
      const qs = new URLSearchParams({ limit: "20" });
      if (oldestId) qs.set("cursor", oldestId);

      const res = await fetch(
        `/api/chat/conversations/${encodeURIComponent(convId)}/messages?${qs.toString()}`,
        { cache: "no-store" }
      );
      const payload = await res.json().catch(() => null);

      if (!res.ok || !payload?.success) {
        const errMsg =
          payload?.message || payload?.error || "Failed to load message history.";
        setChatError(errMsg);
        setPaginationByConv((prev) => ({
          ...prev,
          [convId]: { ...prev[convId], loading: false },
        }));
        return;
      }

      const page = payload.data as {
        messages: ChatMessageDTO[];
        nextCursor: string | null;
        hasMore: boolean;
      };

      updateAllBuckets(
        (item) => item.conversation?.id === convId,
        (item) => ({
          messages: mergeUniqueMessages(item.messages, page.messages, "prepend"),
        })
      );

      setPaginationByConv((prev) => ({
        ...prev,
        [convId]: {
          hasMore: page.hasMore,
          nextCursor: page.nextCursor,
          loading: false,
        },
      }));
    } catch {
      setChatError("Network error while loading older messages.");
      setPaginationByConv((prev) => ({
        ...prev,
        [convId]: { ...prev[convId], loading: false },
      }));
    }
  }, [activeThread, paginationByConv, updateAllBuckets]);

  const dispatchMessage = useCallback(
    async ({
      source,
      content,
      contextPayload,
      tempId,
    }: {
      source: ThreadSource;
      content: string;
      contextPayload: { projectId: string | null; taskId: string | null };
      tempId: string;
    }): Promise<boolean> => {
      const targetTabKey = source.sourceKey;
      const existingConvId = source.conversation?.id ?? null;

      const matchTargetBucket = (item: {
        tabKey: string;
        conversation: { id: string } | null;
      }) =>
        item.tabKey === targetTabKey ||
        Boolean(existingConvId && item.conversation?.id === existingConvId);

      const confirmSavedMessage = (
        convId: string,
        rawMsg: ChatMessageDTO,
        delivered: boolean
      ) => {
        const msg: ChatMessageDTO = {
          ...rawMsg,
          delivered: rawMsg.delivered || delivered,
        };
        updateAllBuckets(
          (item) => item.tabKey === targetTabKey || item.conversation?.id === convId,
          (item) => {
            const alreadyExists = item.messages.some((m) => m.id === msg.id);
            const hasTemp = item.messages.some((m) => m.id === tempId);
            const nextMessages = alreadyExists
              ? item.messages.filter((m) => m.id !== tempId)
              : hasTemp
              ? item.messages.map((m) => (m.id === tempId ? msg : m))
              : mergeUniqueMessages(item.messages, [msg], "append");

            return {
              conversation: item.conversation
                ? { ...item.conversation, lastMessageAt: msg.createdAt }
                : null,
              messages: nextMessages,
            };
          }
        );
      };

      const markTempFailed = (convId: string | null, errorMessage: string) => {
        setChatError(errorMessage);
        updateAllBuckets(
          (item) =>
            matchTargetBucket(item) ||
            Boolean(convId && item.conversation?.id === convId),
          (item) => ({
            messages: item.messages.map((m) =>
              m.id === tempId
                ? { ...m, pending: false, failed: true, errorMessage }
                : m
            ),
          })
        );
      };

      try {
        let convId = existingConvId;
        if (!convId) {
          convId = await openThreadConversation(source);
        }
        if (!convId) {
          markTempFailed(null, "Unable to open conversation.");
          return false;
        }

        const activeSocket = socketRef.current;
        const canSocketSend = Boolean(activeSocket && activeSocket.connected);
        if (canSocketSend && activeSocket) {
          return await new Promise<boolean>((resolve) => {
            activeSocket.emit(
              "message:send",
              {
                conversationId: convId,
                content,
                type: "TEXT",
                ...contextPayload,
              },
              (ack?: {
                ok: boolean;
                data?: { message: ChatMessageDTO };
                error?: string;
              }) => {
                if (!ack?.ok) {
                  markTempFailed(
                    convId,
                    ack?.error || "Unable to send message."
                  );
                  resolve(false);
                  return;
                }
                if (ack.data?.message) {
                  confirmSavedMessage(
                    convId,
                    ack.data.message,
                    source.isOnline
                  );
                }
                resolve(true);
              }
            );
          });
        }

        const res = await fetch(
          `/api/chat/conversations/${encodeURIComponent(convId)}/messages`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              content,
              type: "TEXT",
              ...contextPayload,
            }),
          }
        );
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.success || !body?.data) {
          markTempFailed(
            convId,
            body?.message || body?.error || "Unable to send message."
          );
          return false;
        }
        confirmSavedMessage(convId, body.data as ChatMessageDTO, source.isOnline);
        return true;
      } catch {
        markTempFailed(existingConvId, "Network error while sending message.");
        return false;
      }
    },
    [openThreadConversation, updateAllBuckets]
  );

  const sendMessage = useCallback(
    async (rawContent: string): Promise<boolean> => {
      const content = rawContent.trim();
      if (!content || !activeThread) return false;

      const socket = socketRef.current;
      const canUseSocket = Boolean(socket && socket.connected);
      if (!canUseSocket && connectionStatus !== "http") {
        setChatError("You are offline. Reconnect before sending a message.");
        return false;
      }

      setChatError(null);

      const targetSource = resolveTargetSource(
        activeThread,
        selectedContext,
        currentUser?.id
      );

      let contextPayload: { projectId: string | null; taskId: string | null } = {
        projectId: null,
        taskId: null,
      };

      if (selectedContext) {
        contextPayload = {
          projectId: selectedContext.projectId,
          taskId: selectedContext.taskId,
        };
      } else if (targetSource.scope !== "MENTEE_MENTOR" && targetSource.projectId) {
        contextPayload = { projectId: targetSource.projectId, taskId: null };
      }

      const targetTabKey = targetSource.sourceKey;
      const existingConvId = targetSource.conversation?.id ?? null;
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const tempMsg: ChatMessageDTO = {
        id: tempId,
        conversationId: existingConvId ?? undefined,
        senderId: currentUser?.id ?? "",
        content,
        type: "TEXT",
        projectId: contextPayload.projectId,
        taskId: contextPayload.taskId,
        readAt: null,
        createdAt: new Date().toISOString(),
        pending: true,
      };

      updateAllBuckets(
        (item) =>
          item.tabKey === targetTabKey ||
          Boolean(existingConvId && item.conversation?.id === existingConvId),
        (item) => ({
          messages: [...item.messages, tempMsg],
        })
      );

      return dispatchMessage({
        source: targetSource,
        content,
        contextPayload,
        tempId,
      });
    },
    [
      activeThread,
      connectionStatus,
      currentUser?.id,
      dispatchMessage,
      selectedContext,
      updateAllBuckets,
    ]
  );

  const retryMessage = useCallback(
    async (failedMsg: ChatMessageDTO): Promise<boolean> => {
      if (!activeThread) return false;
      const socket = socketRef.current;
      const canUseSocket = Boolean(socket && socket.connected);
      if (!canUseSocket && connectionStatus !== "http") {
        setChatError("You are offline. Reconnect before retrying.");
        return false;
      }

      setChatError(null);
      const targetSource =
        (failedMsg.conversationId
          ? activeThread.sources.find(
              (s) => s.conversation?.id === failedMsg.conversationId
            )
          : undefined) ??
        resolveTargetSource(activeThread, selectedContext, currentUser?.id);

      const targetTabKey = targetSource.sourceKey;
      const existingConvId = targetSource.conversation?.id ?? null;

      updateAllBuckets(
        (item) =>
          item.tabKey === targetTabKey ||
          Boolean(existingConvId && item.conversation?.id === existingConvId),
        (item) => ({
          messages: item.messages.map((m) =>
            m.id === failedMsg.id
              ? { ...m, pending: true, failed: false, errorMessage: undefined }
              : m
          ),
        })
      );

      return dispatchMessage({
        source: targetSource,
        content: failedMsg.content,
        contextPayload: {
          projectId: failedMsg.projectId ?? null,
          taskId: failedMsg.taskId ?? null,
        },
        tempId: failedMsg.id,
      });
    },
    [
      activeThread,
      connectionStatus,
      currentUser?.id,
      dispatchMessage,
      selectedContext,
      updateAllBuckets,
    ]
  );

  const emitTyping = useCallback(
    (isTyping: boolean) => {
      if (!activeThread) return;
      const convId =
        resolveTargetSource(activeThread, selectedContext, currentUser?.id)
          .conversation?.id ?? activeThread.conversation?.id;
      const socket = socketRef.current;
      if (!convId || !socket || !socket.connected) return;
      socket.emit(isTyping ? "typing:start" : "typing:stop", {
        conversationId: convId,
      });
    },
    [activeThread, currentUser?.id, selectedContext]
  );

  const reconnectSocket = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    setConnectionStatus("reconnecting");
    setChatError(null);
    socket.connect();
  }, []);

  const activeConvIds = activeThread
    ? activeThread.sources
        .map((s) => s.conversation?.id)
        .filter((id): id is string => Boolean(id))
    : [];
  const activeConvId = activeConvIds[0] ?? "";
  const activePagination =
    activeConvIds.length > 0
      ? {
          hasMore: activeConvIds.some((cid) => paginationByConv[cid]?.hasMore),
          nextCursor:
            activeConvIds
              .map((cid) => paginationByConv[cid]?.nextCursor)
              .find(Boolean) ?? null,
          loading: activeConvIds.some((cid) => paginationByConv[cid]?.loading),
        }
      : { hasMore: false, nextCursor: null, loading: false };

  return {
    currentUser,
    mentors,
    projects,
    ownerProjects,
    mentorProjects,
    directConversations,
    openTabs,
    closedThreads,
    activeThread,
    activeTabKey,
    selectedContext,
    loading,
    loadError,
    chatError,
    connectionStatus,
    activePagination,
    isPeerTyping: activeConvIds.some((cid) => Boolean(typingByConv[cid])),
    clearChatError: () => setChatError(null),
    refetchChat: fetchInitialChat,
    selectThreadTab,
    closeThreadTab,
    selectTaskContext,
    loadOlderMessages,
    sendMessage,
    retryMessage,
    emitTyping,
    reconnectSocket,
    makeContactKey,
    makeOwnerKey,
    makeMentorKey,
    makeDirectKey,
    makeMenteeKey,
  };
}
