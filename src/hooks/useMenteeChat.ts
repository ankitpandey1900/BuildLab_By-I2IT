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
}

interface PaginationState {
  hasMore: boolean;
  nextCursor: string | null;
  loading: boolean;
}

interface UseMenteeChatOptions {
  initialMentorId?: string | null;
  initialProjectId?: string | null;
  initialWorkspaceMode?: ChatWorkspaceMode | null;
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

export function useMenteeChat({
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

  const [workspaceMode, setWorkspaceMode] = useState<ChatWorkspaceMode>(
    initialWorkspaceMode ?? "mentee"
  );
  const [openTabKeys, setOpenTabKeys] = useState<string[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<string | null>(null);
  const [selectedContext, setSelectedContext] =
    useState<SelectedTaskContext | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [sending, setSending] = useState<boolean>(false);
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
  const modeInitializedRef = useRef(false);

  // Build unified flat list of all accessible threads across all modes
  const allThreads = useMemo<ActiveWorkspaceThread[]>(() => {
    const list: ActiveWorkspaceThread[] = [];

    for (const m of mentors) {
      list.push({
        tabKey: makeMenteeKey(m.id),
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
        list.push({
          tabKey: makeOwnerKey(project.id, member.id),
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
        list.push({
          tabKey: makeMentorKey(project.id, assignee.id),
          id: assignee.id,
          name: assignee.name,
          image: assignee.image,
          roleLabel: assignee.roleLabel,
          scope: assignee.scope,
          projectId: project.id,
          projectName: project.name,
          isOnline: assignee.isOnline,
          unreadCount: assignee.unreadCount,
          conversation: assignee.conversation,
          messages: assignee.messages,
        });
      }
    }

    for (const conv of directConversations) {
      list.push({
        tabKey: makeDirectKey(conv),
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

    return list;
  }, [mentors, ownerProjects, mentorProjects, directConversations]);

  useEffect(() => {
    activeTabKeyRef.current = activeTabKey;
  }, [activeTabKey]);

  useEffect(() => {
    allThreadsRef.current = allThreads;
  }, [allThreads]);

  const applyInitialData = useCallback(
    (data: InitialChatDataDTO) => {
      setCurrentUser(data.currentUser);
      setMentors(data.mentors ?? []);
      setProjects(data.projects ?? []);
      setOwnerProjects(data.ownerProjects ?? []);
      setMentorProjects(data.mentorProjects ?? []);
      setDirectConversations(data.directConversations ?? []);

      const nextMenteeKeys = (data.mentors ?? []).map((m) => makeMenteeKey(m.id));
      const nextOwnerKeys = (data.ownerProjects ?? []).flatMap((p) =>
        p.members.map((m) => makeOwnerKey(p.id, m.id))
      );
      const nextMentorKeys = (data.mentorProjects ?? []).flatMap((p) =>
        p.assignees.map((a) => makeMentorKey(p.id, a.id))
      );
      const nextDirectKeys = (data.directConversations ?? []).map((c) =>
        makeDirectKey(c)
      );
      const validKeys = new Set([
        ...nextMenteeKeys,
        ...nextOwnerKeys,
        ...nextMentorKeys,
        ...nextDirectKeys,
      ]);

      // Determine best initial mode once
      let resolvedMode = workspaceMode;
      if (!modeInitializedRef.current) {
        modeInitializedRef.current = true;
        if (initialWorkspaceMode) {
          resolvedMode = initialWorkspaceMode;
        } else if (
          initialProjectId &&
          (data.ownerProjects ?? []).some((p) => p.id === initialProjectId) &&
          (data.mentors ?? []).length === 0
        ) {
          resolvedMode = "owner";
        } else if ((data.mentors ?? []).length > 0) {
          resolvedMode = "mentee";
        } else if ((data.mentorProjects ?? []).length > 0) {
          resolvedMode = "mentor";
        } else if ((data.ownerProjects ?? []).length > 0) {
          resolvedMode = "owner";
        } else if ((data.directConversations ?? []).length > 0) {
          resolvedMode = "direct";
        } else {
          resolvedMode = "mentee";
        }
        setWorkspaceMode(resolvedMode);
      }

      // Open default tabs for current mode & preserve any existing open tabs
      setOpenTabKeys((prev) => {
        const preserved = prev.filter((k) => validKeys.has(k));
        if (preserved.length > 0) {
          return preserved;
        }
        if (resolvedMode === "owner") return nextOwnerKeys;
        if (resolvedMode === "mentor") return nextMentorKeys;
        if (resolvedMode === "direct") return nextDirectKeys;
        return nextMenteeKeys;
      });

      // Pick initial active tab
      let nextActive: string | null = null;
      if (resolvedMode === "owner") {
        if (initialProjectId) {
          const proj = (data.ownerProjects ?? []).find(
            (p) => p.id === initialProjectId
          );
          if (proj?.members[0]) {
            nextActive = makeOwnerKey(proj.id, proj.members[0].id);
          }
        }
        nextActive = nextActive ?? nextOwnerKeys[0] ?? null;
      } else if (resolvedMode === "mentor") {
        if (initialProjectId) {
          const proj = (data.mentorProjects ?? []).find(
            (p) => p.id === initialProjectId
          );
          if (proj?.assignees[0]) {
            nextActive = makeMentorKey(proj.id, proj.assignees[0].id);
          }
        }
        nextActive = nextActive ?? nextMentorKeys[0] ?? null;
      } else if (resolvedMode === "direct") {
        nextActive = nextDirectKeys[0] ?? null;
      } else {
        if (data.selectedMentorId) {
          nextActive = makeMenteeKey(data.selectedMentorId);
        } else if (initialProjectId) {
          const matchingProject = (data.projects ?? []).find(
            (p) => p.id === initialProjectId
          );
          const firstTask = matchingProject?.tasks[0];
          if (matchingProject && firstTask?.mentor) {
            nextActive = makeMenteeKey(firstTask.mentor.id);
            setSelectedContext({
              projectId: matchingProject.id,
              projectName: matchingProject.name,
              taskId: firstTask.id,
              taskTitle: firstTask.title,
              mentorId: firstTask.mentor.id,
            });
          }
        }
        nextActive = nextActive ?? nextMenteeKeys[0] ?? null;
      }

      setActiveTabKey((prev) => (prev && validKeys.has(prev) ? prev : nextActive));

      // Initialize pagination map across all existing conversations
      setPaginationByConv((prev) => {
        const next: Record<string, PaginationState> = {};
        const register = (
          conv: { id: string } | null,
          messages: ChatMessageDTO[]
        ) => {
          if (!conv?.id) return;
          next[conv.id] = prev[conv.id] ?? {
            hasMore: messages.length >= 10,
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
    [initialProjectId, initialWorkspaceMode, workspaceMode]
  );

  const fetchInitialChat = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setChatError(null);
    try {
      const qs = initialMentorId
        ? `?mentor=${encodeURIComponent(initialMentorId)}`
        : "";
      const res = await fetch(`/api/chat${qs}`, { cache: "no-store" });
      const payload = await res.json().catch(() => null);

      if (!res.ok || !payload?.success) {
        const msg =
          payload?.message ||
          payload?.error ||
          "Unable to load chat workspace.";
        setLoadError(msg);
        return;
      }

      applyInitialData(payload.data as InitialChatDataDTO);
    } catch {
      setLoadError("Network error while loading chat workspace.");
    } finally {
      setLoading(false);
    }
  }, [initialMentorId, applyInitialData]);

  useEffect(() => {
    void fetchInitialChat();
  }, [fetchInitialChat]);

  const attachConversationToState = useCallback(
    (
      tabKey: string,
      convId: string,
      scope: ChatScope,
      projectId: string | null,
      lastMessageAt: string | null
    ) => {
      const summary = { id: convId, scope, projectId, lastMessageAt };
      setMentors((prev) =>
        prev.map((m) =>
          makeMenteeKey(m.id) === tabKey && !m.conversation
            ? { ...m, conversation: summary }
            : m
        )
      );
      setOwnerProjects((prev) =>
        prev.map((p) => ({
          ...p,
          members: p.members.map((m) =>
            makeOwnerKey(p.id, m.id) === tabKey && !m.conversation
              ? { ...m, conversation: summary }
              : m
          ),
        }))
      );
      setMentorProjects((prev) =>
        prev.map((p) => ({
          ...p,
          assignees: p.assignees.map((a) =>
            makeMentorKey(p.id, a.id) === tabKey && !a.conversation
              ? { ...a, scope, projectId, conversation: summary }
              : a
          ),
        }))
      );
    },
    []
  );

  const openThreadConversation = useCallback(
    async (thread: ActiveWorkspaceThread): Promise<string | null> => {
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
          : thread.tabKey.startsWith("mentor:") && thread.projectId
          ? {
              scope: "PROJECT_MENTOR" as const,
              projectId: thread.projectId,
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
                thread.tabKey,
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

      // HTTP fallback when custom Socket.IO server is unavailable (e.g. plain next dev)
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
          thread.tabKey,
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
        void openThreadConversation(current);
      }
    });

    socket.on("disconnect", () => {
      setConnectionStatus("disconnected");
    });

    socket.io.on("reconnect_attempt", () => {
      setConnectionStatus("reconnecting");
    });

    socket.on("connect_error", (err) => {
      const errAny = err as Error & {
        description?: number | { status?: number };
        context?: { status?: number };
      };
      const status =
        typeof errAny?.description === "number"
          ? errAny.description
          : errAny?.description?.status ?? errAny?.context?.status;

      // If /socket.io returns 404 (plain next dev without custom server.ts), stop polling and switch cleanly to HTTP
      if (status === 404) {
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
      setConnectionStatus("http");
      setChatError(null);
    });

    socket.on(
      "user:presence",
      (payload: { userId: string; isOnline: boolean }) => {
        setMentors((prev) =>
          prev.map((m) =>
            m.id === payload.userId ? { ...m, isOnline: payload.isOnline } : m
          )
        );
        setOwnerProjects((prev) =>
          prev.map((p) => ({
            ...p,
            members: p.members.map((m) =>
              m.id === payload.userId ? { ...m, isOnline: payload.isOnline } : m
            ),
          }))
        );
        setMentorProjects((prev) =>
          prev.map((p) => ({
            ...p,
            assignees: p.assignees.map((a) =>
              a.id === payload.userId ? { ...a, isOnline: payload.isOnline } : a
            ),
          }))
        );
        setDirectConversations((prev) =>
          prev.map((c) =>
            c.id === payload.userId ? { ...c, isOnline: payload.isOnline } : c
          )
        );
      }
    );

    socket.on("message:received", (incoming: ChatMessageDTO) => {
      const convId = incoming.conversationId;
      if (!convId) return;

      const activeThread = allThreadsRef.current.find(
        (t) => t.tabKey === activeTabKeyRef.current
      );
      const isViewingConv = activeThread?.conversation?.id === convId;
      const isFromPeer =
        currentUser?.id ? incoming.senderId !== currentUser.id : true;

      const updateParticipantList = (
        list: ChatParticipantConversationDTO[]
      ): ChatParticipantConversationDTO[] =>
        list.map((item) => {
          if (item.conversation?.id !== convId) return item;
          const nextMessages = mergeUniqueMessages(
            item.messages,
            [incoming],
            "append"
          );
          const alreadyHad = item.messages.some((msg) => msg.id === incoming.id);
          return {
            ...item,
            unreadCount:
              !isViewingConv && isFromPeer && !alreadyHad
                ? item.unreadCount + 1
                : isViewingConv
                ? 0
                : item.unreadCount,
            conversation: {
              ...item.conversation,
              lastMessageAt: incoming.createdAt,
            },
            messages: nextMessages,
          };
        });

      setMentors((prev) =>
        prev.map((m) => {
          if (m.conversation?.id !== convId) return m;
          const alreadyHad = m.messages.some((msg) => msg.id === incoming.id);
          return {
            ...m,
            unreadCount:
              !isViewingConv && isFromPeer && !alreadyHad
                ? (m.unreadCount ?? 0) + 1
                : isViewingConv
                ? 0
                : m.unreadCount ?? 0,
            conversation: {
              ...m.conversation,
              lastMessageAt: incoming.createdAt,
            },
            messages: mergeUniqueMessages(m.messages, [incoming], "append"),
          };
        })
      );

      setOwnerProjects((prev) =>
        prev.map((p) => ({
          ...p,
          members: updateParticipantList(p.members),
        }))
      );

      setMentorProjects((prev) =>
        prev.map((p) => ({
          ...p,
          assignees: updateParticipantList(p.assignees),
        }))
      );

      setDirectConversations((prev) => updateParticipantList(prev));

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
        const markReadOnMessages = (messages: ChatMessageDTO[]) =>
          messages.map((msg) => {
            if (msg.senderId === receipt.readerId || msg.readAt) return msg;
            if (
              receipt.messageIds &&
              receipt.messageIds.length > 0 &&
              !receipt.messageIds.includes(msg.id)
            ) {
              return msg;
            }
            return { ...msg, readAt: receipt.readAt };
          });

        const clearUnreadIfReaderIsMe = (existingCount: number) =>
          currentUser?.id && receipt.readerId === currentUser.id
            ? 0
            : existingCount;

        setMentors((prev) =>
          prev.map((m) =>
            m.conversation?.id === receipt.conversationId
              ? {
                  ...m,
                  unreadCount: clearUnreadIfReaderIsMe(m.unreadCount ?? 0),
                  messages: markReadOnMessages(m.messages),
                }
              : m
          )
        );

        const updateParticipants = (list: ChatParticipantConversationDTO[]) =>
          list.map((item) =>
            item.conversation?.id === receipt.conversationId
              ? {
                  ...item,
                  unreadCount: clearUnreadIfReaderIsMe(item.unreadCount),
                  messages: markReadOnMessages(item.messages),
                }
              : item
          );

        setOwnerProjects((prev) =>
          prev.map((p) => ({ ...p, members: updateParticipants(p.members) }))
        );
        setMentorProjects((prev) =>
          prev.map((p) => ({ ...p, assignees: updateParticipants(p.assignees) }))
        );
        setDirectConversations((prev) => updateParticipants(prev));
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
    currentUser?.id,
  ]);

  const activeThread = useMemo(
    () => allThreads.find((t) => t.tabKey === activeTabKey) ?? null,
    [allThreads, activeTabKey]
  );

  // Join active room and clear unread messages when viewing a thread
  useEffect(() => {
    if (!activeThread || connectionStatus !== "connected" || !currentUser?.id) {
      return;
    }

    void openThreadConversation(activeThread).then((convId) => {
      if (!convId) return;
      const hasUnreadFromPeer =
        activeThread.unreadCount > 0 ||
        activeThread.messages.some(
          (m) => m.senderId !== currentUser.id && !m.readAt
        );
      if (hasUnreadFromPeer) {
        emitReadReceipt(convId);
      }
    });
  }, [
    activeThread,
    connectionStatus,
    currentUser?.id,
    emitReadReceipt,
    openThreadConversation,
  ]);

  const modeThreads = useMemo(() => {
    if (workspaceMode === "owner") {
      return allThreads.filter((t) => t.tabKey.startsWith("owner:"));
    }
    if (workspaceMode === "mentor") {
      return allThreads.filter((t) => t.tabKey.startsWith("mentor:"));
    }
    if (workspaceMode === "direct") {
      return allThreads.filter((t) => t.tabKey.startsWith("direct:"));
    }
    return allThreads.filter((t) => t.tabKey.startsWith("mentee:"));
  }, [allThreads, workspaceMode]);

  const openTabs = useMemo(
    () =>
      openTabKeys
        .map((key) => modeThreads.find((t) => t.tabKey === key))
        .filter((t): t is ActiveWorkspaceThread => Boolean(t)),
    [openTabKeys, modeThreads]
  );

  const closedModeThreads = useMemo(
    () => modeThreads.filter((t) => !openTabKeys.includes(t.tabKey)),
    [modeThreads, openTabKeys]
  );

  const switchWorkspaceMode = useCallback(
    (nextMode: ChatWorkspaceMode) => {
      setChatError(null);
      setWorkspaceMode(nextMode);
      setSelectedContext(null);

      const prefix = `${nextMode}:`;
      const matchingThreads = allThreads.filter((t) =>
        t.tabKey.startsWith(prefix)
      );
      const firstKey = matchingThreads[0]?.tabKey ?? null;

      setOpenTabKeys((prev) => {
        const existingForMode = prev.filter((k) => k.startsWith(prefix));
        if (existingForMode.length > 0) return prev;
        return Array.from(
          new Set([...prev, ...matchingThreads.map((t) => t.tabKey)])
        );
      });

      setActiveTabKey(firstKey);
    },
    [allThreads]
  );

  const selectThreadTab = useCallback((tabKey: string) => {
    setChatError(null);
    setOpenTabKeys((prev) =>
      prev.includes(tabKey) ? prev : [...prev, tabKey]
    );
    setActiveTabKey(tabKey);

    setSelectedContext((prev) => {
      if (!prev) return null;
      if (tabKey === makeMenteeKey(prev.mentorId)) return prev;
      if (tabKey.startsWith("mentor:") && prev.assigneeId) {
        return tabKey === makeMentorKey(prev.projectId, prev.assigneeId)
          ? prev
          : null;
      }
      return null;
    });
  }, []);

  const closeThreadTab = useCallback(
    (tabKey: string) => {
      setOpenTabKeys((prev) => {
        const next = prev.filter((k) => k !== tabKey);
        if (activeTabKey === tabKey) {
          const modePrefix = `${workspaceMode}:`;
          const remainingInMode = next.filter((k) => k.startsWith(modePrefix));
          setActiveTabKey(remainingInMode[0] ?? null);
          setSelectedContext(null);
        }
        return next;
      });
    },
    [activeTabKey, workspaceMode]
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

      const targetKey =
        workspaceMode === "mentor" && task.assigneeId
          ? makeMentorKey(task.projectId, task.assigneeId)
          : makeMenteeKey(task.mentorId);

      setOpenTabKeys((prev) =>
        prev.includes(targetKey) ? prev : [...prev, targetKey]
      );
      setActiveTabKey(targetKey);
    },
    [selectedContext, workspaceMode]
  );

  const loadOlderMessages = useCallback(async () => {
    const convId = activeThread?.conversation?.id;
    if (!convId) return;

    const currentPagination = paginationByConv[convId];
    if (currentPagination?.loading || currentPagination?.hasMore === false) {
      return;
    }

    const oldestId = activeThread.messages[0]?.id;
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

      const prependToList = (list: ChatParticipantConversationDTO[]) =>
        list.map((item) =>
          item.conversation?.id === convId
            ? {
                ...item,
                messages: mergeUniqueMessages(
                  item.messages,
                  page.messages,
                  "prepend"
                ),
              }
            : item
        );

      setMentors((prev) =>
        prev.map((m) =>
          m.conversation?.id === convId
            ? {
                ...m,
                messages: mergeUniqueMessages(
                  m.messages,
                  page.messages,
                  "prepend"
                ),
              }
            : m
        )
      );
      setOwnerProjects((prev) =>
        prev.map((p) => ({ ...p, members: prependToList(p.members) }))
      );
      setMentorProjects((prev) =>
        prev.map((p) => ({ ...p, assignees: prependToList(p.assignees) }))
      );
      setDirectConversations((prev) => prependToList(prev));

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
  }, [activeThread, paginationByConv]);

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

      setSending(true);
      setChatError(null);

      const appendSavedMessage = (convId: string, msg: ChatMessageDTO) => {
        const appendToList = (list: ChatParticipantConversationDTO[]) =>
          list.map((item) =>
            item.conversation?.id === convId
              ? {
                  ...item,
                  conversation: {
                    ...item.conversation,
                    lastMessageAt: msg.createdAt,
                  },
                  messages: mergeUniqueMessages(
                    item.messages,
                    [msg],
                    "append"
                  ),
                }
              : item
          );

        setMentors((prev) =>
          prev.map((m) =>
            m.conversation?.id === convId
              ? {
                  ...m,
                  conversation: {
                    ...m.conversation,
                    lastMessageAt: msg.createdAt,
                  },
                  messages: mergeUniqueMessages(
                    m.messages,
                    [msg],
                    "append"
                  ),
                }
              : m
          )
        );
        setOwnerProjects((prev) =>
          prev.map((p) => ({ ...p, members: appendToList(p.members) }))
        );
        setMentorProjects((prev) =>
          prev.map((p) => ({
            ...p,
            assignees: appendToList(p.assignees),
          }))
        );
        setDirectConversations((prev) => appendToList(prev));
      };

      try {
        let convId = activeThread.conversation?.id ?? null;
        if (!convId) {
          convId = await openThreadConversation(activeThread);
        }
        if (!convId) {
          setSending(false);
          return false;
        }

        let contextPayload: { projectId: string | null; taskId: string | null } = {
          projectId: null,
          taskId: null,
        };

        if (workspaceMode === "mentee") {
          contextPayload =
            selectedContext && selectedContext.mentorId === activeThread.id
              ? {
                  projectId: selectedContext.projectId,
                  taskId: selectedContext.taskId,
                }
              : { projectId: null, taskId: null };
        } else if (workspaceMode === "mentor") {
          contextPayload =
            selectedContext && selectedContext.assigneeId === activeThread.id
              ? {
                  projectId: selectedContext.projectId,
                  taskId: selectedContext.taskId,
                }
              : { projectId: activeThread.projectId, taskId: null };
        } else if (activeThread.projectId) {
          contextPayload = { projectId: activeThread.projectId, taskId: null };
        }

        if (canUseSocket && socket) {
          const ok = await new Promise<boolean>((resolve) => {
            socket.emit(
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
                  setChatError(ack?.error || "Unable to send message.");
                  resolve(false);
                  return;
                }
                if (ack.data?.message) {
                  appendSavedMessage(convId, ack.data.message);
                }
                resolve(true);
              }
            );
          });

          return ok;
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
          setChatError(body?.message || body?.error || "Unable to send message.");
          return false;
        }
        appendSavedMessage(convId, body.data as ChatMessageDTO);
        return true;
      } finally {
        setSending(false);
      }
    },
    [
      activeThread,
      connectionStatus,
      openThreadConversation,
      selectedContext,
      workspaceMode,
    ]
  );

  const emitTyping = useCallback(
    (isTyping: boolean) => {
      const convId = activeThread?.conversation?.id;
      const socket = socketRef.current;
      if (!convId || !socket || !socket.connected) return;
      socket.emit(isTyping ? "typing:start" : "typing:stop", {
        conversationId: convId,
      });
    },
    [activeThread]
  );

  const reconnectSocket = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    setConnectionStatus("reconnecting");
    setChatError(null);
    socket.connect();
  }, []);

  const activeConvId = activeThread?.conversation?.id ?? "";
  const activePagination = activeConvId
    ? paginationByConv[activeConvId] ?? {
        hasMore: false,
        nextCursor: null,
        loading: false,
      }
    : { hasMore: false, nextCursor: null, loading: false };

  const unreadByMode = useMemo(() => {
    const sum = (items: Array<{ unreadCount?: number }>) =>
      items.reduce((acc, item) => acc + (item.unreadCount ?? 0), 0);
    return {
      mentee: sum(mentors),
      owner: sum(ownerProjects.flatMap((p) => p.members)),
      mentor: sum(mentorProjects.flatMap((p) => p.assignees)),
      direct: sum(directConversations),
    };
  }, [mentors, ownerProjects, mentorProjects, directConversations]);

  return {
    currentUser,
    workspaceMode,
    switchWorkspaceMode,
    mentors,
    projects,
    ownerProjects,
    mentorProjects,
    directConversations,
    openTabs,
    closedModeThreads,
    activeThread,
    activeTabKey,
    selectedContext,
    loading,
    loadError,
    chatError,
    sending,
    connectionStatus,
    activePagination,
    unreadByMode,
    isPeerTyping: Boolean(activeConvId && typingByConv[activeConvId]),
    clearChatError: () => setChatError(null),
    refetchChat: fetchInitialChat,
    selectThreadTab,
    closeThreadTab,
    selectTaskContext,
    loadOlderMessages,
    sendMessage,
    emitTyping,
    reconnectSocket,
    makeOwnerKey,
    makeMentorKey,
    makeDirectKey,
    makeMenteeKey,
  };
}
