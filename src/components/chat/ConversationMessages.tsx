"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  Command,
  Loader2,
  MessageSquareText,
  RotateCcw,
  X,
} from "lucide-react";
import type {
  ChatMentorProjectDTO,
  ChatMessageDTO,
  ChatOwnerProjectDTO,
  ChatSidebarProjectDTO,
} from "@/lib/services/chat-types";
import type {
  ActiveWorkspaceThread,
  SelectedTaskContext,
} from "@/hooks/useMenteeChat";
import { getInitials } from "@/components/chat/MentorTabsBar";

interface ConversationMessagesProps {
  currentUserId: string;
  activeThread: ActiveWorkspaceThread;
  projects: ChatSidebarProjectDTO[];
  ownerProjects?: ChatOwnerProjectDTO[];
  mentorProjects?: ChatMentorProjectDTO[];
  selectedContext: SelectedTaskContext | null;
  hasMore: boolean;
  loadingHistory: boolean;
  isPeerTyping: boolean;
  chatError: string | null;
  onClearContext: () => void;
  onLoadOlder: () => void;
  onDismissError: () => void;
  onRetryMessage?: (message: ChatMessageDTO) => void;
}

function formatDayDivider(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const timeStr = date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  if (isToday) {
    return `Today · ${timeStr}`;
  }
  const dayStr = date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
  return `${dayStr} · ${timeStr}`;
}

function formatMsgTime(isoString: string): string {
  return new Date(isoString).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function isSameCalendarDay(aIso: string, bIso: string): boolean {
  const a = new Date(aIso);
  const b = new Date(bIso);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export const ConversationMessages: React.FC<ConversationMessagesProps> = ({
  currentUserId,
  activeThread,
  projects,
  ownerProjects = [],
  mentorProjects = [],
  selectedContext,
  hasMore,
  loadingHistory,
  isPeerTyping,
  chatError,
  onClearContext,
  onLoadOlder,
  onDismissError,
  onRetryMessage,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const prevScrollHeightRef = useRef<number>(0);
  const prevFirstMsgIdRef = useRef<string | undefined>(undefined);
  const prevLastMsgIdRef = useRef<string | undefined>(undefined);
  const prevTabKeyRef = useRef<string>(activeThread.tabKey);

  const taskLookup = useMemo(() => {
    const map = new Map<string, { projectName: string; taskTitle: string }>();
    for (const p of projects) {
      for (const t of p.tasks) {
        map.set(t.id, { projectName: p.name, taskTitle: t.title });
      }
    }
    for (const p of ownerProjects) {
      for (const t of p.tasks ?? []) {
        map.set(t.id, { projectName: p.name, taskTitle: t.title });
      }
    }
    for (const p of mentorProjects) {
      for (const t of p.tasks) {
        map.set(t.id, { projectName: p.name, taskTitle: t.title });
      }
    }
    return map;
  }, [projects, ownerProjects, mentorProjects]);

  const projectLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) map.set(p.id, p.name);
    for (const p of ownerProjects) map.set(p.id, p.name);
    for (const p of mentorProjects) map.set(p.id, p.name);
    if (activeThread.projectId && activeThread.projectName) {
      map.set(activeThread.projectId, activeThread.projectName);
    }
    return map;
  }, [
    projects,
    ownerProjects,
    mentorProjects,
    activeThread.projectId,
    activeThread.projectName,
  ]);

  // Preserve scroll offset when prepending older messages; scroll to bottom on new messages/tab switch
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const msgs = activeThread.messages;
    const firstId = msgs[0]?.id;
    const lastId = msgs[msgs.length - 1]?.id;
    const threadChanged = prevTabKeyRef.current !== activeThread.tabKey;

    if (threadChanged) {
      container.scrollTop = container.scrollHeight;
    } else if (
      prevFirstMsgIdRef.current &&
      firstId &&
      firstId !== prevFirstMsgIdRef.current &&
      lastId === prevLastMsgIdRef.current
    ) {
      const heightDiff = container.scrollHeight - prevScrollHeightRef.current;
      container.scrollTop += Math.max(0, heightDiff);
    } else if (lastId !== prevLastMsgIdRef.current) {
      container.scrollTop = container.scrollHeight;
    }

    prevTabKeyRef.current = activeThread.tabKey;
    prevFirstMsgIdRef.current = firstId;
    prevLastMsgIdRef.current = lastId;
    prevScrollHeightRef.current = container.scrollHeight;
  }, [activeThread.tabKey, activeThread.messages]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (isPeerTyping && container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [isPeerTyping]);

  const peerInitials = getInitials(activeThread.name);

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 min-h-0 bg-[var(--bg-canvas)] overflow-y-auto p-6 flex flex-col gap-4"
    >
      {/* Task context bar (shown only when a task is selected) */}
      {selectedContext && (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[var(--radius-md)] px-3 py-2 flex items-center justify-between gap-3 max-w-[700px] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-7 rounded-[var(--radius-sm)] bg-[var(--accent-primary-subtle)] flex items-center justify-center text-[var(--accent-primary)] shrink-0">
              <Command size={14} strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                {selectedContext.taskTitle}
              </p>
              <p className="text-xs text-[var(--text-tertiary)] truncate">
                {selectedContext.projectName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClearContext}
            className="text-xs px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)] transition-colors shrink-0 cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      {/* Live Error Banner */}
      {chatError && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-[var(--accent-red)] max-w-[700px]"
        >
          <span>{chatError}</span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="hover:opacity-80 transition-opacity cursor-pointer"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Pagination button */}
      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onLoadOlder}
            disabled={loadingHistory}
            className="px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {loadingHistory ? (
              <>
                <Loader2 size={14} strokeWidth={1.5} className="animate-spin" />
                <span>Loading older messages</span>
              </>
            ) : (
              <span>Load older messages</span>
            )}
          </button>
        </div>
      )}

      {/* Empty conversation state */}
      {activeThread.messages.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-10 space-y-2.5">
          <div className="size-10 rounded-full bg-[var(--bg-surface)] border border-[var(--border-default)] flex items-center justify-center text-[var(--text-secondary)]">
            <MessageSquareText size={18} strokeWidth={1.5} />
          </div>
          <p className="text-sm font-medium text-[var(--text-primary)]">
            Start a conversation with {activeThread.name}
          </p>
          <p className="text-xs text-[var(--text-tertiary)] max-w-md leading-relaxed">
            {selectedContext
              ? `Messages will reference "${selectedContext.taskTitle}" in ${selectedContext.projectName}.`
              : activeThread.projectName
              ? `Messages appear under ${activeThread.projectName}.`
              : "Write a message below or pick an open task in the sidebar to attach context."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col">
          {activeThread.messages.map((msg: ChatMessageDTO, index: number) => {
            const prevMsg = index > 0 ? activeThread.messages[index - 1] : null;
            const prevSameDay =
              prevMsg !== null && isSameCalendarDay(prevMsg.createdAt, msg.createdAt);
            const showDateDivider = !prevSameDay;
            const isFirstInGroup =
              showDateDivider || prevMsg?.senderId !== msg.senderId;

            const isOutgoing = msg.senderId === currentUserId;
            const isSending = msg.status === "sending" || Boolean(msg.pending);
            const isFailed = msg.status === "failed" || Boolean(msg.failed);
            const isDelivered = Boolean(msg.delivered || activeThread.isOnline);
            const contextMeta = msg.taskId
              ? taskLookup.get(msg.taskId)
              : msg.projectId
              ? {
                  projectName: projectLookup.get(msg.projectId) ?? "Project",
                  taskTitle: "",
                }
              : null;

            const rowSpacing = showDateDivider
              ? ""
              : isFirstInGroup
              ? "mt-3"
              : "mt-1";

            return (
              <React.Fragment key={msg.clientMessageId || msg.id}>
                {showDateDivider && (
                  <div
                    className={`flex items-center gap-3 h-5 ${
                      index > 0 ? "mt-4 mb-3" : "mb-3"
                    }`}
                  >
                    <div className="flex-1 h-px bg-[var(--border-subtle)]" />
                    <span className="text-xs font-medium text-[var(--text-tertiary)] tabular-nums whitespace-nowrap">
                      {formatDayDivider(msg.createdAt)}
                    </span>
                    <div className="flex-1 h-px bg-[var(--border-subtle)]" />
                  </div>
                )}

                {isOutgoing ? (
                  <div className={`flex flex-col items-end ${rowSpacing}`}>
                    <div
                      className={`max-w-[min(640px,82%)] bg-[var(--chat-sent-bg)] text-[var(--chat-sent-text)] shadow-[0_1px_2px_rgba(0,0,0,0.2)] px-[14px] py-[10px] ${
                        isFirstInGroup
                          ? "rounded-[14px] rounded-tr-[4px]"
                          : "rounded-[14px]"
                      } ${isSending ? "opacity-85" : ""} ${
                        isFailed ? "ring-1 ring-[var(--accent-red)]" : ""
                      }`}
                    >
                      {contextMeta && (
                        <div className="text-[11px] font-mono text-[var(--chat-sent-context)] mb-1">
                          {contextMeta.taskTitle
                            ? `${contextMeta.projectName} / ${contextMeta.taskTitle}`
                            : contextMeta.projectName}
                        </div>
                      )}
                      <div className="flow-root text-sm leading-snug">
                        <span className="whitespace-pre-wrap break-words">
                          {msg.content}
                        </span>
                        <span className="float-right ml-3 mt-1.5 inline-flex items-center gap-1 text-[11px] leading-none text-[var(--chat-sent-meta)] tabular-nums select-none">
                          <span>{formatMsgTime(msg.createdAt)}</span>
                          {isSending ? (
                            <Clock
                              size={11}
                              strokeWidth={2}
                              aria-label="Sending"
                            />
                          ) : isFailed ? (
                            <AlertCircle
                              size={12}
                              strokeWidth={2}
                              aria-label="Failed to send"
                            />
                          ) : msg.readAt ? (
                            <CheckCheck
                              size={14}
                              strokeWidth={2.2}
                              className="text-[var(--chat-sent-seen)]"
                              aria-label="Seen"
                            />
                          ) : isDelivered ? (
                            <CheckCheck
                              size={14}
                              strokeWidth={2}
                              aria-label="Delivered"
                            />
                          ) : (
                            <Check
                              size={13}
                              strokeWidth={2}
                              aria-label="Sent"
                            />
                          )}
                        </span>
                      </div>
                    </div>
                    {isFailed && (
                      <div className="flex items-center gap-2 mt-1 text-xs text-[var(--accent-red)]">
                        <span>{msg.errorMessage || "Not sent"}</span>
                        {onRetryMessage && msg.retryable !== false && (
                          <button
                            type="button"
                            onClick={() => onRetryMessage(msg)}
                            className="inline-flex items-center gap-1 font-medium underline underline-offset-2 hover:opacity-80 cursor-pointer"
                          >
                            <RotateCcw size={12} strokeWidth={2} />
                            <span>Retry</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    className={`flex items-start gap-2.5 justify-start ${rowSpacing}`}
                  >
                    {isFirstInGroup ? (
                      activeThread.image ? (
                        <img
                          src={activeThread.image}
                          alt={activeThread.name}
                          className="size-7 rounded-full object-cover shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.2)]"
                        />
                      ) : (
                        <div className="size-7 rounded-full bg-[var(--bg-surface-elevated)] flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.2)]">
                          <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                            {peerInitials}
                          </span>
                        </div>
                      )
                    ) : (
                      <div className="w-7 shrink-0" aria-hidden="true" />
                    )}

                    <div
                      className={`max-w-[min(700px,82%)] bg-[var(--chat-recv-bg)] text-[var(--chat-recv-text)] shadow-[0_1px_2px_rgba(0,0,0,0.16)] px-[14px] py-[10px] ${
                        isFirstInGroup
                          ? "rounded-[14px] rounded-tl-[4px]"
                          : "rounded-[14px]"
                      }`}
                    >
                      {isFirstInGroup && (
                        <div className="text-[11.5px] font-semibold leading-tight text-[var(--chat-recv-sender)] mb-1">
                          {activeThread.name}
                        </div>
                      )}
                      {contextMeta && (
                        <div className="text-[11px] font-mono text-[var(--chat-recv-meta)] mb-1">
                          {contextMeta.taskTitle
                            ? `${contextMeta.projectName} / ${contextMeta.taskTitle}`
                            : contextMeta.projectName}
                        </div>
                      )}
                      <div className="flow-root text-sm leading-snug">
                        <span className="whitespace-pre-wrap break-words">
                          {msg.content}
                        </span>
                        <span className="float-right ml-3 mt-1.5 inline-flex items-center text-[11px] leading-none text-[var(--chat-recv-meta)] tabular-nums select-none">
                          {formatMsgTime(msg.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}

          {isPeerTyping && (
            <div className="flex items-start gap-2.5 mt-3">
              {activeThread.image ? (
                <img
                  src={activeThread.image}
                  alt={activeThread.name}
                  className="size-7 rounded-full object-cover shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.2)]"
                />
              ) : (
                <div className="size-7 rounded-full bg-[var(--bg-surface-elevated)] flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.2)]">
                  <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                    {peerInitials}
                  </span>
                </div>
              )}
              <div className="bg-[var(--chat-recv-bg)] text-[var(--chat-recv-meta)] shadow-[0_1px_2px_rgba(0,0,0,0.16)] rounded-[14px] rounded-tl-[4px] px-[14px] py-[10px] text-xs">
                {activeThread.name} is typing...
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
