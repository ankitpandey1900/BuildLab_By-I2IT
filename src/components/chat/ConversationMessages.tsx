"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Command, Loader2, MessageSquareText, X } from "lucide-react";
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
    return `TODAY · ${timeStr}`;
  }
  const dayStr = date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
  return `${dayStr.toUpperCase()} · ${timeStr}`;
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
    for (const p of mentorProjects) {
      for (const t of p.tasks) {
        map.set(t.id, { projectName: p.name, taskTitle: t.title });
      }
    }
    return map;
  }, [projects, mentorProjects]);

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

  const activeBannerTitle = selectedContext
    ? selectedContext.projectName
    : activeThread.scope === "PROJECT_OWNER"
    ? `${activeThread.projectName ?? "Project"} · Owner Chat`
    : activeThread.projectName
    ? `${activeThread.projectName} · Mentorship`
    : "General Mentorship Conversation";

  const activeBannerSubtitle = selectedContext
    ? `${selectedContext.projectName}  /  ${selectedContext.taskTitle}`
    : activeThread.scope === "PROJECT_OWNER"
    ? `Project-scoped conversation with ${activeThread.name} (${activeThread.roleLabel})`
    : activeThread.projectName
    ? `Project conversation under ${activeThread.projectName}`
    : "General chat — no specific project or task context attached";

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 bg-[#09090b] overflow-y-auto p-[24px] flex flex-col gap-[18px]"
    >
      {/* Conversation context banner */}
      <div className="bg-[#15131c] border border-[#332a43] rounded-[9px] p-[12px] flex items-center justify-between gap-3 max-w-[700px] shrink-0">
        <div className="flex items-center gap-[10px] min-w-0">
          <div className="size-[30px] rounded-[7px] bg-[#29213a] flex items-center justify-center text-[#c4b5fd] shrink-0">
            {selectedContext ? (
              <Command size={14} />
            ) : (
              <MessageSquareText size={14} />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#f4f4f5] truncate">
              {activeBannerTitle}
            </p>
            <p className="text-[10px] text-[#a1a1aa] mt-[3px] truncate">
              {activeBannerSubtitle}
            </p>
          </div>
        </div>

        {selectedContext && (
          <button
            type="button"
            onClick={onClearContext}
            className="text-[10px] px-2 py-1 rounded-[6px] border border-[#332a43] text-[#c4b5fd] hover:bg-[#29213a] shrink-0 cursor-pointer"
          >
            Clear context
          </button>
        )}
      </div>

      {/* Live Error Banner */}
      {chatError && (
        <div
          role="alert"
          className="rounded-[9px] border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-[11px] text-rose-300 max-w-[700px]"
        >
          <span>{chatError}</span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="text-rose-300/80 hover:text-rose-200 cursor-pointer"
          >
            <X size={13} />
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
            className="px-3 py-1.5 rounded-[7px] border border-[#29292f] bg-[#18181b] hover:border-[#49405e] text-[11px] text-[#a1a1aa] hover:text-[#f4f4f5] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {loadingHistory ? (
              <>
                <Loader2 size={12} className="animate-spin" />
                <span>Loading older messages...</span>
              </>
            ) : (
              <span>Load older messages</span>
            )}
          </button>
        </div>
      )}

      {/* Empty conversation state */}
      {activeThread.messages.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-10 space-y-2">
          <div className="size-10 rounded-full bg-[#211b31] border border-[#44335e] flex items-center justify-center text-[#c4b5fd]">
            <MessageSquareText size={18} />
          </div>
          <p className="text-[13px] font-medium text-[#f4f4f5]">
            Start a conversation with {activeThread.name}
          </p>
          <p className="text-[11px] text-[#71717a] max-w-md">
            {selectedContext
              ? `Your next message will reference "${selectedContext.taskTitle}" in ${selectedContext.projectName}.`
              : activeThread.projectName
              ? `Send a message below in ${activeThread.projectName}.`
              : "Send a general message below or pick an open task in the sidebar to attach project context."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-[18px]">
          {activeThread.messages.map((msg: ChatMessageDTO, index: number) => {
            const prevMsg = index > 0 ? activeThread.messages[index - 1] : null;
            const showDateDivider =
              !prevMsg || !isSameCalendarDay(prevMsg.createdAt, msg.createdAt);

            const isOutgoing = msg.senderId === currentUserId;
            const contextMeta = msg.taskId
              ? taskLookup.get(msg.taskId)
              : msg.projectId
              ? {
                  projectName: projectLookup.get(msg.projectId) ?? "Project",
                  taskTitle: "",
                }
              : null;

            return (
              <React.Fragment key={msg.id}>
                {showDateDivider && (
                  <div className="flex items-center gap-[10px] h-[20px]">
                    <div className="flex-1 h-px bg-[#202027]" />
                    <span className="text-[10px] font-medium text-[#71717a] whitespace-nowrap">
                      {formatDayDivider(msg.createdAt)}
                    </span>
                    <div className="flex-1 h-px bg-[#202027]" />
                  </div>
                )}

                {isOutgoing ? (
                  <div className="flex justify-end">
                    <div className="max-w-[min(644px,85%)] bg-[#211b31] border border-[#44335e] rounded-[12px] p-[12px] flex flex-col gap-[8px]">
                      {contextMeta && (
                        <span className="text-[10px] font-mono text-[#c4b5fd] opacity-85">
                          {contextMeta.taskTitle
                            ? `${contextMeta.projectName} / ${contextMeta.taskTitle}`
                            : contextMeta.projectName}
                        </span>
                      )}
                      <p className="text-[13px] text-[#f4f4f5] leading-normal whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                      <span className="text-[10px] text-[#71717a]">
                        {formatMsgTime(msg.createdAt)}
                        {msg.readAt ? "  ·  Seen" : ""}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-[10px] justify-start">
                    {activeThread.image ? (
                      <img
                        src={activeThread.image}
                        alt={activeThread.name}
                        className="size-[28px] rounded-full object-cover shrink-0 border border-[#29292f]"
                      />
                    ) : (
                      <div className="size-[28px] rounded-full bg-[#29243c] flex items-center justify-center shrink-0">
                        <span className="text-[9px] font-semibold text-[#ddd6fe]">
                          {peerInitials}
                        </span>
                      </div>
                    )}
                    <div className="max-w-[min(747px,85%)] bg-[#202024] border border-[#29292f] rounded-[12px] p-[12px] flex flex-col gap-[8px]">
                      {contextMeta && (
                        <span className="text-[10px] font-mono text-[#a1a1aa]">
                          {contextMeta.taskTitle
                            ? `${contextMeta.projectName} / ${contextMeta.taskTitle}`
                            : contextMeta.projectName}
                        </span>
                      )}
                      <p className="text-[13px] text-[#f4f4f5] leading-normal whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                      <span className="text-[10px] text-[#71717a]">
                        {formatMsgTime(msg.createdAt)}
                      </span>
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}

          {isPeerTyping && (
            <div className="flex items-center gap-[10px]">
              <div className="size-[28px] rounded-full bg-[#29243c] flex items-center justify-center shrink-0">
                <span className="text-[9px] font-semibold text-[#ddd6fe]">
                  {peerInitials}
                </span>
              </div>
              <div className="bg-[#202024] border border-[#29292f] rounded-[12px] px-3 py-2 text-[11px] text-[#a1a1aa] italic">
                {activeThread.name} is typing...
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
