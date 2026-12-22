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
  currentUserId?: string | null;
  initialMentorId?: string | null;
  initialProjectId?: string | null;
  initialWorkspaceMode?: ChatWorkspaceMode | null;
  embedded?: boolean;
}

export const MenteeChatWorkspace: React.FC<MenteeChatWorkspaceProps> = ({
  currentUserId = null,
  initialMentorId = null,
  initialProjectId = null,
  initialWorkspaceMode = null,
  embedded = false,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const {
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
    isPeerTyping,
    clearChatError,
    refetchChat,
    selectThreadTab,
    closeThreadTab,
    selectTaskContext,
    loadOlderMessages,
    sendMessage,
    retryMessage,
    emitTyping,
    reconnectSocket,
  } = useMenteeChat({
    currentUserId,
    initialMentorId,
    initialProjectId,
    initialWorkspaceMode,
  });

  const hasAnyConversations =
    mentors.length > 0 ||
    projects.length > 0 ||
    ownerProjects.some((p) => p.members.length > 0) ||
    mentorProjects.some((p) => p.assignees.length > 0) ||
    directConversations.length > 0;

  const isEmptyState = !loading && !loadError && !hasAnyConversations;

  const renderStatusPill = () => {
    if (loading || connectionStatus === "idle") {
      return (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] h-7 px-3 rounded-full flex items-center gap-2 shrink-0">
          <span className="size-2 rounded-full bg-[var(--text-tertiary)] shrink-0" />
          <span className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
            {loading ? "Loading" : "Inactive"}
          </span>
        </div>
      );
    }

    if (connectionStatus === "connected") {
      return (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] h-7 px-3 rounded-full flex items-center gap-2 shrink-0">
          <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
          <span className="text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
            Connected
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
          className="bg-[var(--bg-surface)] border border-[var(--border-default)] hover:border-[var(--border-hover)] h-7 px-3 rounded-full flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
        >
          <span className="size-2 rounded-full bg-amber-500 shrink-0" />
          <span>HTTP fallback · Retry</span>
        </button>
      );
    }

    if (
      connectionStatus === "connecting" ||
      connectionStatus === "reconnecting"
    ) {
      return (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] h-7 px-3 rounded-full flex items-center gap-2 shrink-0">
          <span className="size-2 rounded-full bg-amber-500 shrink-0" />
          <span className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
            {connectionStatus === "reconnecting"
              ? "Reconnecting"
              : "Connecting"}
          </span>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={reconnectSocket}
        className="bg-rose-500/10 border border-rose-500/30 h-7 px-3 rounded-full flex items-center gap-1.5 text-xs font-medium text-[var(--accent-red)] hover:bg-rose-500/20 transition-colors cursor-pointer shrink-0"
      >
        <WifiOff size={14} strokeWidth={1.5} />
        <span>Disconnected · Retry</span>
      </button>
    );
  };

  return (
    <div
      className={`bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col overflow-hidden ${
        embedded ? "h-[78vh] min-h-[540px]" : "flex-1 min-h-0"
      }`}
    >
      {/* Workspace header */}
      <div className="bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-[var(--text-primary)] leading-tight">
            Chat
          </h1>
          <p className="text-xs text-[var(--text-tertiary)] truncate mt-0.5">
            Project and mentorship conversations
          </p>
        </div>

        {renderStatusPill()}
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3 text-[var(--text-secondary)]">
            <Loader2
              size={24}
              strokeWidth={1.5}
              className="animate-spin text-[var(--accent-primary)]"
            />
            <p className="text-xs">Loading conversations</p>
          </div>
        </div>
      )}

      {/* Initial load error state */}
      {!loading && loadError && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md w-full rounded-[var(--radius-lg)] border border-rose-500/30 bg-[var(--bg-surface)] p-6 text-center space-y-4">
            <AlertCircle
              size={24}
              strokeWidth={1.5}
              className="mx-auto text-[var(--accent-red)]"
            />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Unable to load chat
              </h2>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {loadError}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refetchChat()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] hover:border-[var(--border-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <RefreshCw size={14} strokeWidth={1.5} />
              <span>Try again</span>
            </button>
          </div>
        </div>
      )}

      {/* Empty state */}
      {isEmptyState && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md w-full rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 text-center space-y-3">
            <div className="size-10 mx-auto rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] flex items-center justify-center text-[var(--text-secondary)]">
              <MessageSquareOff size={18} strokeWidth={1.5} />
            </div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              No active conversations
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Conversations appear here once you have an open assigned task with
              a mentor, mentor a project, or collaborate on a project you own.
            </p>
            <button
              type="button"
              onClick={() => void refetchChat()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)] transition-colors cursor-pointer"
            >
              <RefreshCw size={14} strokeWidth={1.5} />
              <span>Check again</span>
            </button>
          </div>
        </div>
      )}

      {/* Active Workspace Body */}
      {!loading && !loadError && !isEmptyState && currentUser && (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          <ChatSidebar
            activeThread={activeThread}
            projects={projects}
            ownerProjects={ownerProjects}
            mentorProjects={mentorProjects}
            selectedContext={selectedContext}
            currentUserId={currentUser.id}
            onSelectTask={selectTaskContext}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          />

          <section className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[var(--bg-canvas)]">
            <MentorTabsBar
              openTabs={openTabs}
              closedEligibleThreads={closedThreads}
              activeTabKey={activeTabKey}
              emptyAddTitle="Contacts"
              onSelectThread={selectThreadTab}
              onCloseTab={closeThreadTab}
            />

            {activeThread ? (
              <>
                <ConversationHeader
                  activeThread={activeThread}
                  switcherThreads={[...openTabs, ...closedThreads]}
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
                  onRetryMessage={(msg) => void retryMessage(msg)}
                />

                <MessageComposer
                  mentorName={activeThread.name}
                  contextTaskTitle={selectedContext?.taskTitle}
                  disabled={
                    connectionStatus !== "connected" &&
                    connectionStatus !== "http"
                  }
                  onSend={sendMessage}
                  onTypingChange={emitTyping}
                />
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  No open tabs
                </p>
                <p className="text-xs text-[var(--text-tertiary)]">
                  Open a contact tab using + above to continue chatting.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
