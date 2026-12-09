"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Loader2,
  MessageSquareOff,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import {
  useMenteeChat,
  type ChatWorkspaceMode,
} from "@/hooks/useMenteeChat";
import { ChatSidebar } from "@/components/chat/ChatSidebar";
import { MentorTabsBar } from "@/components/chat/MentorTabsBar";
import { ConversationHeader } from "@/components/chat/ConversationHeader";
import { ConversationMessages } from "@/components/chat/ConversationMessages";
import { MessageComposer } from "@/components/chat/MessageComposer";

interface MenteeChatWorkspaceProps {
  initialMentorId?: string | null;
  initialProjectId?: string | null;
  initialWorkspaceMode?: ChatWorkspaceMode | null;
  embedded?: boolean;
}

export const MenteeChatWorkspace: React.FC<MenteeChatWorkspaceProps> = ({
  initialMentorId = null,
  initialProjectId = null,
  initialWorkspaceMode = null,
  embedded = false,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const {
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
    isPeerTyping,
    clearChatError,
    refetchChat,
    selectThreadTab,
    closeThreadTab,
    selectTaskContext,
    loadOlderMessages,
    sendMessage,
    emitTyping,
    reconnectSocket,
  } = useMenteeChat({
    initialMentorId,
    initialProjectId,
    initialWorkspaceMode,
  });

  const hasModeItems =
    workspaceMode === "owner"
      ? ownerProjects.some((p) => p.members.length > 0)
      : workspaceMode === "mentor"
      ? mentorProjects.some((p) => p.assignees.length > 0)
      : workspaceMode === "direct"
      ? directConversations.length > 0
      : mentors.length > 0 && projects.length > 0;

  const isEmptyState = !loading && !loadError && !hasModeItems;

  const availableTabs: Array<{
    mode: ChatWorkspaceMode;
    label: string;
    unread: number;
  }> = [
    { mode: "mentee", label: "Mentee", unread: unreadByMode.mentee },
    ...(mentorProjects.length > 0 || workspaceMode === "mentor"
      ? [{ mode: "mentor" as const, label: "Mentor", unread: unreadByMode.mentor }]
      : []),
    ...(ownerProjects.length > 0 || workspaceMode === "owner"
      ? [{ mode: "owner" as const, label: "Owner", unread: unreadByMode.owner }]
      : []),
    ...(directConversations.length > 0 || workspaceMode === "direct"
      ? [{ mode: "direct" as const, label: "Team", unread: unreadByMode.direct }]
      : []),
  ];

  const headerTitle =
    workspaceMode === "owner"
      ? "Owner Chat"
      : workspaceMode === "mentor"
      ? "Mentor Workspace"
      : workspaceMode === "direct"
      ? "Team Messages"
      : "Mentor Chat";

  const renderStatusPill = () => {
    if (loading || connectionStatus === "idle") {
      return (
        <div className="bg-[#18181b] border border-[#29292f] h-[26px] px-3 rounded-[13px] flex items-center justify-center shrink-0">
          <span className="text-[11px] font-medium text-[#a1a1aa] whitespace-nowrap">
            {loading
              ? "Loading..."
              : workspaceMode === "mentee"
              ? "○ No task assigned"
              : "○ No active workspace"}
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

    if (connectionStatus === "http") {
      return (
        <button
          type="button"
          onClick={reconnectSocket}
          title="Socket.IO unavailable on this server; messages send via HTTP API"
          className="bg-[#1b1b22] border border-[#332a43] h-[26px] px-3 rounded-[13px] flex items-center gap-1.5 text-[11px] font-medium text-[#c4b5fd] hover:border-[#514166] cursor-pointer shrink-0"
        >
          <span>● &nbsp;HTTP Mode · Retry WS</span>
        </button>
      );
    }

    if (connectionStatus === "connecting" || connectionStatus === "reconnecting") {
      return (
        <div className="bg-amber-500/10 border border-amber-500/20 h-[26px] px-3 rounded-[13px] flex items-center justify-center shrink-0">
          <span className="text-[11px] font-medium text-amber-300 whitespace-nowrap">
            ● &nbsp;
            {connectionStatus === "reconnecting" ? "Reconnecting..." : "Connecting..."}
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

  const emptyCopy =
    workspaceMode === "owner"
      ? {
          title: "No project members to chat with",
          body: "Once contributors or maintainers join a project you own, all members appear here grouped by project regardless of task status.",
        }
      : workspaceMode === "mentor"
      ? {
          title: "No mentored project assignees",
          body: "Projects where you mentor at least one open task appear here along with every task assignee in those projects.",
        }
      : workspaceMode === "direct"
      ? {
          title: "No team conversations yet",
          body: "Messages initiated by project owners or project mentors appear here automatically.",
        }
      : {
          title: "No task assigned",
          body: "You have no open project tasks assigned with a mentor yet. Once a project maintainer assigns you to an open task with a mentor, your chat workspace will connect automatically.",
        };

  return (
    <div
      className={`bg-[#09090b] text-[#f4f4f5] flex flex-col ${
        embedded ? "h-[78vh] min-h-[540px]" : "flex-1 min-h-[calc(100vh-68px)]"
      }`}
    >
      {/* Workspace header */}
      <div className="bg-[#09090b] border-b border-[#202027] px-[24px] py-[14px] flex flex-wrap items-center justify-between gap-[12px] shrink-0">
        <div className="min-w-0 flex flex-col gap-[4px]">
          <span className="text-[11px] text-[#a1a1aa] truncate">
            BuildLab Chat &nbsp;/&nbsp; Multi-project workspace
          </span>
          <h1 className="text-[22px] font-semibold text-[#f4f4f5] leading-tight">
            {headerTitle}
          </h1>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {availableTabs.length > 1 && (
            <div className="inline-flex items-center p-1 rounded-[9px] bg-[#111114] border border-[#29292f] gap-1">
              {availableTabs.map((tab) => {
                const isSelected = workspaceMode === tab.mode;
                return (
                  <button
                    key={tab.mode}
                    type="button"
                    onClick={() => switchWorkspaceMode(tab.mode)}
                    className={`h-[26px] px-3 rounded-[6px] text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#22202b] border border-[#49405e] text-[#f4f4f5]"
                        : "text-[#a1a1aa] hover:text-[#f4f4f5] border border-transparent"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.unread > 0 && (
                      <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#8b5cf6] text-white text-[9px] font-semibold flex items-center justify-center">
                        {tab.unread > 9 ? "9+" : tab.unread}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {renderStatusPill()}
        </div>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3 text-[#a1a1aa]">
            <Loader2 size={24} className="animate-spin text-[#8b5cf6]" />
            <p className="text-xs">Loading chat workspaces...</p>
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
                Unable to open Chat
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

      {/* Empty state for current mode */}
      {isEmptyState && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md w-full rounded-xl border border-[#29292f] bg-[#111114] p-6 text-center space-y-3">
            <div className="size-11 mx-auto rounded-full bg-[#211b31] border border-[#44335e] flex items-center justify-center text-[#c4b5fd]">
              <MessageSquareOff size={20} />
            </div>
            <h2 className="text-sm font-semibold text-[#f4f4f5]">
              {emptyCopy.title}
            </h2>
            <p className="text-xs text-[#a1a1aa] leading-relaxed">
              {emptyCopy.body}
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

      {/* Active Workspace Body */}
      {!loading && !loadError && !isEmptyState && currentUser && (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          <ChatSidebar
            workspaceMode={workspaceMode}
            projects={projects}
            ownerProjects={ownerProjects}
            mentorProjects={mentorProjects}
            directConversations={directConversations}
            activeTabKey={activeTabKey}
            selectedContext={selectedContext}
            currentUserId={currentUser.id}
            onSelectTask={selectTaskContext}
            onSelectThread={selectThreadTab}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          />

          <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#09090b]">
            <MentorTabsBar
              openTabs={openTabs}
              closedEligibleThreads={closedModeThreads}
              activeTabKey={activeTabKey}
              emptyAddTitle={
                workspaceMode === "owner"
                  ? "Project Members"
                  : workspaceMode === "mentor"
                  ? "Project Assignees"
                  : "Eligible Mentors"
              }
              onSelectThread={selectThreadTab}
              onCloseTab={closeThreadTab}
            />

            {activeThread ? (
              <>
                <ConversationHeader
                  activeThread={activeThread}
                  switcherThreads={[...openTabs, ...closedModeThreads]}
                  connectionStatus={connectionStatus}
                  hasContextSelected={Boolean(selectedContext)}
                  hasMoreHistory={activePagination.hasMore}
                  onSelectThread={selectThreadTab}
                  onClearContext={() => selectTaskContext(null)}
                  onLoadOlder={() => void loadOlderMessages()}
                  onRefresh={() => void refetchChat()}
                />

                <ConversationMessages
                  currentUserId={currentUser.id}
                  activeThread={activeThread}
                  projects={projects}
                  ownerProjects={ownerProjects}
                  mentorProjects={mentorProjects}
                  selectedContext={selectedContext}
                  hasMore={activePagination.hasMore}
                  loadingHistory={activePagination.loading}
                  isPeerTyping={isPeerTyping}
                  chatError={chatError}
                  onClearContext={() => selectTaskContext(null)}
                  onLoadOlder={() => void loadOlderMessages()}
                  onDismissError={clearChatError}
                />

                <MessageComposer
                  mentorName={activeThread.name}
                  contextTaskTitle={selectedContext?.taskTitle}
                  disabled={
                    connectionStatus !== "connected" &&
                    connectionStatus !== "http"
                  }
                  sending={sending}
                  onSend={sendMessage}
                  onTypingChange={emitTyping}
                />
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <p className="text-sm font-medium text-[#f4f4f5]">
                  All conversation tabs are closed
                </p>
                <p className="text-xs text-[#71717a]">
                  Select a contact using the + tab button above or from the sidebar.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
