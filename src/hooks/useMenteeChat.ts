"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  ChatMentorTabDTO,
  ChatMessageDTO,
  ChatSidebarProjectDTO,
  ChatUserSummary,
  InitialChatDataDTO,
} from "@/lib/services/chat-types";

export type SocketConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "disconnected"
  | "reconnecting";

export interface SelectedTaskContext {
  projectId: string;
  projectName: string;
  taskId: string;
  taskTitle: string;
  mentorId: string;
}

interface PaginationState {
  hasMore: boolean;
  nextCursor: string | null;
  loading: boolean;
}

interface UseMenteeChatOptions {
  initialMentorId?: string | null;
  initialProjectId?: string | null;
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

export function useMenteeChat({
  initialMentorId = null,
  initialProjectId = null,
}: UseMenteeChatOptions = {}) {
  const [currentUser, setCurrentUser] = useState<ChatUserSummary | null>(null);
  const [mentors, setMentors] = useState<ChatMentorTabDTO[]>([]);
  const [projects, setProjects] = useState<ChatSidebarProjectDTO[]>([]);
  const [openTabIds, setOpenTabIds] = useState<string[]>([]);
  const [activeMentorId, setActiveMentorId] = useState<string | null>(null);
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
  const activeMentorIdRef = useRef<string | null>(null);
  const mentorsRef = useRef<ChatMentorTabDTO[]>([]);

  useEffect(() => {
    activeMentorIdRef.current = activeMentorId;
  }, [activeMentorId]);

  useEffect(() => {
    mentorsRef.current = mentors;
  }, [mentors]);

  const applyInitialData = useCallback(
    (data: InitialChatDataDTO) => {
      setCurrentUser(data.currentUser);
      setMentors(data.mentors);
      setProjects(data.projects);

      const eligibleIds = data.mentors.map((m) => m.id);
      setOpenTabIds((prev) => {
        const preserved = prev.filter((id) => eligibleIds.includes(id));
        if (preserved.length > 0) {
          if (data.selectedMentorId && !preserved.includes(data.selectedMentorId)) {
            return [...preserved, data.selectedMentorId];
          }
          return preserved;
        }
        return eligibleIds;
      });

      // Resolve initial selected mentor from ?mentor= or initialProjectId's first open task
      let nextSelected = data.selectedMentorId;
      if (!nextSelected && initialProjectId) {
        const matchingProject = data.projects.find((p) => p.id === initialProjectId);
        const firstTask = matchingProject?.tasks[0];
        if (firstTask) {
          nextSelected = firstTask.mentor.id;
          setSelectedContext({
            projectId: matchingProject.id,
            projectName: matchingProject.name,
            taskId: firstTask.id,
            taskTitle: firstTask.title,
            mentorId: firstTask.mentor.id,
          });
        }
      }
      if (!nextSelected) {
        nextSelected = data.mentors[0]?.id ?? null;
      }

      setActiveMentorId((prev) =>
        prev && eligibleIds.includes(prev) ? prev : nextSelected
      );

      // Initialize pagination flags (assume older messages might exist if we received 10)
      setPaginationByConv((prev) => {
        const next: Record<string, PaginationState> = {};
        for (const m of data.mentors) {
          if (!m.conversation?.id) continue;
          const convId = m.conversation.id;
          next[convId] = prev[convId] ?? {
            hasMore: m.messages.length >= 10,
            nextCursor: m.messages[0]?.id ?? null,
            loading: false,
          };
        }
        return next;
      });
    },
    [initialProjectId]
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
          "Unable to load mentor chat workspace.";
        setLoadError(msg);
        return;
      }

      applyInitialData(payload.data as InitialChatDataDTO);
    } catch {
      setLoadError("Network error while loading mentor chat workspace.");
    } finally {
      setLoading(false);
    }
  }, [initialMentorId, applyInitialData]);

  useEffect(() => {
    void fetchInitialChat();
  }, [fetchInitialChat]);

  const openMentorConversation = useCallback(
    (mentorId: string): Promise<string | null> => {
      return new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          resolve(null);
          return;
        }

        socket.emit(
          "conversation:open",
          { mentorId },
          (ack?: {
            ok: boolean;
            data?: { conversationId: string; lastMessageAt: string | null };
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
            setMentors((prev) =>
              prev.map((m) =>
                m.id === mentorId && !m.conversation
                  ? {
                      ...m,
                      conversation: {
                        id: convId,
                        lastMessageAt: ack.data?.lastMessageAt ?? null,
                      },
                    }
                  : m
              )
            );
            resolve(convId);
          }
        );
      });
    },
    []
  );

  const emitReadReceipt = useCallback((conversationId: string) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    socket.emit("message:read", { conversationId });
  }, []);

  const hasEligibleWorkspace =
    !loading && !loadError && mentors.length > 0 && projects.length > 0;

  // Single Socket.IO connection: ONLY upgrade/connect when eligible assigned tasks exist
  useEffect(() => {
    if (!hasEligibleWorkspace) {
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
      const currentMentor = activeMentorIdRef.current;
      if (currentMentor) {
        void openMentorConversation(currentMentor);
      }
    });

    socket.on("disconnect", () => {
      setConnectionStatus("disconnected");
    });

    socket.io.on("reconnect_attempt", () => {
      setConnectionStatus("reconnecting");
    });

    socket.on("connect_error", (err) => {
      setConnectionStatus("disconnected");
      setChatError(
        err?.message || "Real-time connection could not be established."
      );
    });

    socket.on(
      "conversation:ready",
      (payload: {
        conversationId: string;
        mentorId: string;
        lastMessageAt: string | null;
      }) => {
        setMentors((prev) =>
          prev.map((m) =>
            m.id === payload.mentorId
              ? {
                  ...m,
                  conversation: {
                    id: payload.conversationId,
                    lastMessageAt: payload.lastMessageAt,
                  },
                }
              : m
          )
        );
      }
    );

    socket.on("message:received", (incoming: ChatMessageDTO) => {
      const convId = incoming.conversationId;
      if (!convId) return;

      setMentors((prev) =>
        prev.map((m) => {
          if (m.conversation?.id !== convId) return m;
          const nextMessages = mergeUniqueMessages(
            m.messages,
            [incoming],
            "append"
          );
          return {
            ...m,
            conversation: {
              ...m.conversation,
              lastMessageAt: incoming.createdAt,
            },
            messages: nextMessages,
          };
        })
      );

      // Clear typing indicator for this conversation
      setTypingByConv((prev) =>
        prev[convId] ? { ...prev, [convId]: false } : prev
      );

      // Mark peer message as read if user is actively viewing this conversation
      const activeMentor = mentorsRef.current.find(
        (m) => m.id === activeMentorIdRef.current
      );
      if (
        activeMentor?.conversation?.id === convId &&
        incoming.senderId === activeMentor.id
      ) {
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
        setMentors((prev) =>
          prev.map((m) => {
            if (m.conversation?.id !== receipt.conversationId) return m;
            return {
              ...m,
              messages: m.messages.map((msg) => {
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
            };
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
  }, [hasEligibleWorkspace, emitReadReceipt, openMentorConversation]);

  // Ensure active mentor conversation room is joined and unread messages marked read
  useEffect(() => {
    if (!activeMentorId || connectionStatus !== "connected") return;
    const mentor = mentors.find((m) => m.id === activeMentorId);
    if (!mentor) return;

    void openMentorConversation(activeMentorId).then((convId) => {
      if (!convId) return;
      const hasUnreadFromMentor = mentor.messages.some(
        (m) => m.senderId === mentor.id && !m.readAt
      );
      if (hasUnreadFromMentor) {
        emitReadReceipt(convId);
      }
    });
  }, [activeMentorId, connectionStatus, emitReadReceipt, mentors, openMentorConversation]);

  const activeMentor = useMemo(
    () => mentors.find((m) => m.id === activeMentorId) ?? null,
    [mentors, activeMentorId]
  );

  const openTabs = useMemo(
    () =>
      openTabIds
        .map((id) => mentors.find((m) => m.id === id))
        .filter((m): m is ChatMentorTabDTO => Boolean(m)),
    [openTabIds, mentors]
  );

  const closedEligibleMentors = useMemo(
    () => mentors.filter((m) => !openTabIds.includes(m.id)),
    [mentors, openTabIds]
  );

  const selectMentorTab = useCallback((mentorId: string) => {
    setChatError(null);
    setOpenTabIds((prev) =>
      prev.includes(mentorId) ? prev : [...prev, mentorId]
    );
    setActiveMentorId(mentorId);

    // Keep selectedContext only if it belongs to the newly selected mentor
    setSelectedContext((prev) =>
      prev && prev.mentorId === mentorId ? prev : null
    );
  }, []);

  const closeMentorTab = useCallback(
    (mentorId: string) => {
      setOpenTabIds((prev) => {
        const next = prev.filter((id) => id !== mentorId);
        if (activeMentorId === mentorId) {
          const idx = prev.indexOf(mentorId);
          const fallbackId = next[idx] ?? next[idx - 1] ?? null;
          setActiveMentorId(fallbackId);
          setSelectedContext(null);
        }
        return next;
      });
    },
    [activeMentorId]
  );

  const selectTaskContext = useCallback(
    (task: SelectedTaskContext | null) => {
      if (!task) {
        setSelectedContext(null);
        return;
      }

      // Clicking the already-selected task toggles back to General chat
      if (
        selectedContext?.taskId === task.taskId &&
        selectedContext?.projectId === task.projectId
      ) {
        setSelectedContext(null);
        return;
      }

      setChatError(null);
      setSelectedContext(task);
      setOpenTabIds((prev) =>
        prev.includes(task.mentorId) ? prev : [...prev, task.mentorId]
      );
      setActiveMentorId(task.mentorId);
    },
    [selectedContext]
  );

  const loadOlderMessages = useCallback(async () => {
    const convId = activeMentor?.conversation?.id;
    if (!convId) return;

    const currentPagination = paginationByConv[convId];
    if (currentPagination?.loading || currentPagination?.hasMore === false) {
      return;
    }

    const oldestId = activeMentor.messages[0]?.id;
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
  }, [activeMentor, paginationByConv]);

  const sendMessage = useCallback(
    async (rawContent: string): Promise<boolean> => {
      const content = rawContent.trim();
      if (!content || !activeMentor) return false;

      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        setChatError("You are offline. Reconnect before sending a message.");
        return false;
      }

      setSending(true);
      setChatError(null);

      try {
        let convId = activeMentor.conversation?.id ?? null;
        if (!convId) {
          convId = await openMentorConversation(activeMentor.id);
        }
        if (!convId) {
          setSending(false);
          return false;
        }

        const contextPayload =
          selectedContext && selectedContext.mentorId === activeMentor.id
            ? {
                projectId: selectedContext.projectId,
                taskId: selectedContext.taskId,
              }
            : { projectId: null, taskId: null };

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
                const msg = ack.data.message;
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
              }
              resolve(true);
            }
          );
        });

        return ok;
      } finally {
        setSending(false);
      }
    },
    [activeMentor, openMentorConversation, selectedContext]
  );

  const emitTyping = useCallback(
    (isTyping: boolean) => {
      const convId = activeMentor?.conversation?.id;
      const socket = socketRef.current;
      if (!convId || !socket || !socket.connected) return;
      socket.emit(isTyping ? "typing:start" : "typing:stop", {
        conversationId: convId,
      });
    },
    [activeMentor]
  );

  const reconnectSocket = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    setConnectionStatus("reconnecting");
    setChatError(null);
    socket.connect();
  }, []);

  const activeConvId = activeMentor?.conversation?.id ?? "";
  const activePagination = activeConvId
    ? paginationByConv[activeConvId] ?? {
        hasMore: false,
        nextCursor: null,
        loading: false,
      }
    : { hasMore: false, nextCursor: null, loading: false };

  return {
    currentUser,
    mentors,
    openTabs,
    closedEligibleMentors,
    projects,
    activeMentor,
    activeMentorId,
    selectedContext,
    loading,
    loadError,
    chatError,
    sending,
    connectionStatus,
    activePagination,
    isMentorTyping: Boolean(activeConvId && typingByConv[activeConvId]),
    clearChatError: () => setChatError(null),
    refetchChat: fetchInitialChat,
    selectMentorTab,
    closeMentorTab,
    selectTaskContext,
    loadOlderMessages,
    sendMessage,
    emitTyping,
    reconnectSocket,
  };
}
