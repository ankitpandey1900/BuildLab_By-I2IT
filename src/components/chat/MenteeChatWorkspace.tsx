"use client";

import React, { useState } from "react";
import { AlertCircle, Loader2, MessageSquareOff, RefreshCw, WifiOff } from "lucide-react";
import { useMenteeChat } from "@/hooks/useMenteeChat";
import { ChatSidebar } from "@/components/chat/ChatSidebar";
import { MentorTabsBar } from "@/components/chat/MentorTabsBar";
import { ConversationHeader } from "@/components/chat/ConversationHeader";
import { ConversationMessages } from "@/components/chat/ConversationMessages";
import { MessageComposer } from "@/components/chat/MessageComposer";

interface MenteeChatWorkspaceProps {
  initialMentorId?: string | null;
  initialProjectId?: string | null;
  embedded?: boolean;
}

export const MenteeChatWorkspace: React.FC<MenteeChatWorkspaceProps> = ({
  initialMentorId = null,
  initialProjectId = null,
  embedded = false,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const {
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
    isMentorTyping,
    clearChatError,
    refetchChat,
    selectMentorTab,
    closeMentorTab,
    selectTaskContext,
    loadOlderMessages,
    sendMessage,
    emitTyping,
    reconnectSocket,
  } = useMenteeChat({ initialMentorId, initialProjectId });

  const hasNoTasks = !loading && !loadError && (mentors.length === 0 || projects.length === 0);

  const renderStatusPill = () => {
    if (loading || hasNoTasks || connectionStatus === "idle") {
      return (
        <div className="bg-[#18181b] border border-[#29292f] h-[26px] px-3 rounded-[13px] flex items-center justify-center shrink-0">
          <span className="text-[11px] font-medium text-[#a1a1aa] whitespace-nowrap">
            {loading ? "Loading..." : "○ No task assigned"}
          </span>
        </div>
      );
    }

    if (connectionStatus === "connected") {
      return (
        <div className="bg-[#10251d] h-[26px] px-3 rounded-[13px] flex items-center justify-center shrink-0">
          <span className="text-[11px] font-medium text-[#6ee7b7] whitespace-nowrap">
            ● &nbsp;Connected
          </span>
        </div>
      );
    }

    if (connectionStatus === "connecting" || connectionStatus === "reconnecting") {
      return (
        <div className="bg-amber-500/10 border border-amber-500/20 h-[26px] px-3 rounded-[13px] flex items-center justify-center shrink-0">
          <span className="text-[11px] font-medium text-amber-300 whitespace-nowrap">
            ● &nbsp;{connectionStatus === "reconnecting" ? "Reconnecting..." : "Connecting..."}
          </span>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={reconnectSocket}
        className="bg-rose-500/10 border border-rose-500/25 h-[26px] px-3 rounded-[13px] flex items-center gap-1.5 text-[11px] font-medium text-rose-400 hover:bg-rose-500/20 cursor-pointer shrink-0"
      >
        <WifiOff size={11} />
        <span>Disconnected · Retry</span>
      </button>
    );
  };

  return (
    <div
      className={`bg-[#09090b] text-[#f4f4f5] flex flex-col ${
        embedded ? "h-[78vh] min-h-[540px]" : "flex-1 min-h-[calc(100vh-68px)]"
      }`}
    >
      {/* Project chat page header (Figma 49:31) */}
      <div className="bg-[#09090b] border-b border-[#202027] px-[24px] py-[16px] flex items-center justify-between gap-[16px] shrink-0">
        <div className="min-w-0 flex flex-col gap-[4px]">
          <span className="text-[11px] text-[#a1a1aa] truncate">
            Mentor Workspace &nbsp;/&nbsp; Multi-project chat
          </span>
          <h1 className="text-[22px] font-semibold text-[#f4f4f5] leading-tight">
            Mentor Chat
          </h1>
        </div>
        {renderStatusPill()}
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3 text-[#a1a1aa]">
            <Loader2 size={24} className="animate-spin text-[#8b5cf6]" />
            <p className="text-xs">Loading eligible mentor workspaces...</p>
          </div>
        </div>
      )}

      {/* Initial load error state */}
      {!loading && loadError && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md w-full rounded-xl border border-rose-500/25 bg-[#111114] p-6 text-center space-y-4">
            <AlertCircle size={28} className="mx-auto text-rose-400" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#f4f4f5]">
                Unable to open Mentor Chat
              </h2>
              <p className="text-xs text-[#a1a1aa] leading-relaxed">{loadError}</p>
            </div>
            <button
              type="button"
              onClick={() => void refetchChat()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#24212e] border border-[#514166] text-xs font-medium text-[#c4b5fd] hover:opacity-90 cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Try again</span>
            </button>
          </div>
        </div>
      )}

      {/* Empty eligibility state */}
      {hasNoTasks && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md w-full rounded-xl border border-[#29292f] bg-[#111114] p-6 text-center space-y-3">
            <div className="size-11 mx-auto rounded-full bg-[#211b31] border border-[#44335e] flex items-center justify-center text-[#c4b5fd]">
              <MessageSquareOff size={20} />
            </div>
            <h2 className="text-sm font-semibold text-[#f4f4f5]">
              No task assigned
            </h2>
            <p className="text-xs text-[#a1a1aa] leading-relaxed">
              You have no <strong className="text-[#f4f4f5]">open</strong> project tasks assigned
              with a mentor yet. Once a project maintainer assigns you to an open task with a mentor,
              your chat workspace will connect automatically.
            </p>
            <button
              type="button"
              onClick={() => void refetchChat()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181b] border border-[#29292f] text-xs text-[#c4c4cc] hover:text-[#f4f4f5] cursor-pointer"
            >
              <RefreshCw size={12} />
              <span>Check again</span>
            </button>
          </div>
        </div>
      )}

      {/* Active Workspace Body (Figma 49:38) */}
      {!loading && !loadError && !hasNoTasks && (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          <ChatSidebar
            projects={projects}
            selectedContext={selectedContext}
            onSelectTask={selectTaskContext}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          />

          <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#09090b]">
            <MentorTabsBar
              openTabs={openTabs}
              closedEligibleMentors={closedEligibleMentors}
              activeMentorId={activeMentorId}
              onSelectMentor={selectMentorTab}
              onCloseTab={closeMentorTab}
            />

            {activeMentor && currentUser ? (
              <>
                <ConversationHeader
                  activeMentor={activeMentor}
                  allMentors={mentors}
                  connectionStatus={connectionStatus}
                  hasContextSelected={Boolean(selectedContext)}
                  hasMoreHistory={activePagination.hasMore}
                  onSelectMentor={selectMentorTab}
                  onClearContext={() => selectTaskContext(null)}
                  onLoadOlder={() => void loadOlderMessages()}
                  onRefresh={() => void refetchChat()}
                />

                <ConversationMessages
                  currentUserId={currentUser.id}
                  activeMentor={activeMentor}
                  projects={projects}
                  selectedContext={selectedContext}
                  hasMore={activePagination.hasMore}
                  loadingHistory={activePagination.loading}
                  isMentorTyping={isMentorTyping}
                  chatError={chatError}
                  onClearContext={() => selectTaskContext(null)}
                  onLoadOlder={() => void loadOlderMessages()}
                  onDismissError={clearChatError}
                />

                <MessageComposer
                  mentorName={activeMentor.name}
                  contextTaskTitle={selectedContext?.taskTitle}
                  disabled={connectionStatus !== "connected"}
                  sending={sending}
                  onSend={sendMessage}
                  onTypingChange={emitTyping}
                />
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <p className="text-sm font-medium text-[#f4f4f5]">
                  All mentor tabs are closed
                </p>
                <p className="text-xs text-[#71717a]">
                  Select a mentor using the + tab button above or click a task in the sidebar.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
