"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  History,
  MessageCircle,
  MoreHorizontal,
  RefreshCw,
} from "lucide-react";
import type {
  ActiveWorkspaceThread,
  SocketConnectionStatus,
} from "@/hooks/useMenteeChat";
import { getInitials } from "@/components/chat/MentorTabsBar";

interface ConversationHeaderProps {
  activeThread: ActiveWorkspaceThread;
  switcherThreads: ActiveWorkspaceThread[];
  connectionStatus: SocketConnectionStatus;
  hasContextSelected: boolean;
  hasMoreHistory: boolean;
  onSelectThread: (tabKey: string) => void;
  onClearContext: () => void;
  onLoadOlder: () => void;
  onRefresh: () => void;
}

export const ConversationHeader: React.FC<ConversationHeaderProps> = ({
  activeThread,
  switcherThreads,
  connectionStatus,
  hasContextSelected,
  hasMoreHistory,
  onSelectThread,
  onClearContext,
  onLoadOlder,
  onRefresh,
}) => {
  const [showSwitcherDropdown, setShowSwitcherDropdown] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const switchRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (switchRef.current && !switchRef.current.contains(e.target as Node)) {
        setShowSwitcherDropdown(false);
      }
      if (
        actionsRef.current &&
        !actionsRef.current.contains(e.target as Node)
      ) {
        setShowActionsMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const initials = getInitials(activeThread.name);
  const subtitle = activeThread.projectName
    ? `${activeThread.roleLabel} · ${activeThread.projectName}`
    : activeThread.roleLabel;

  const statusMeta = activeThread.isOnline
    ? { label: "Online", dotClass: "bg-emerald-500" }
    : connectionStatus === "connected"
    ? { label: "Away", dotClass: "bg-[var(--text-tertiary)]" }
    : connectionStatus === "http"
    ? { label: "HTTP fallback", dotClass: "bg-amber-500" }
    : { label: "Disconnected", dotClass: "bg-rose-500" };

  return (
    <div className="min-h-16 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] px-5 py-3 flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <div className="relative shrink-0">
          {activeThread.image ? (
            <img
              src={activeThread.image}
              alt={activeThread.name}
              className="size-9 rounded-full object-cover shrink-0 border border-[var(--border-default)]"
            />
          ) : (
            <div className="size-9 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] flex items-center justify-center shrink-0">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                {initials}
              </span>
            </div>
          )}
          <span
            title={activeThread.isOnline ? "Online" : "Offline"}
            className={`absolute bottom-0 right-0 size-2.5 rounded-full ring-2 ring-[var(--bg-surface)] ${
              activeThread.isOnline
                ? "bg-emerald-500"
                : "bg-[var(--text-tertiary)]"
            }`}
          />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] truncate">
              {activeThread.name}
            </h3>
            {switcherThreads.length > 1 && (
              <div className="relative" ref={switchRef}>
                <button
                  type="button"
                  onClick={() => setShowSwitcherDropdown((v) => !v)}
                  title="Switch conversation"
                  aria-label="Switch conversation"
                  className="size-6 rounded-[var(--radius-sm)] bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)] transition-colors cursor-pointer"
                >
                  <ChevronDown size={14} strokeWidth={1.5} />
                </button>
                {showSwitcherDropdown && (
                  <div className="absolute left-0 top-full mt-1.5 z-30 w-64 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--modal-bg)] shadow-lg p-1.5 space-y-1 max-h-72 overflow-y-auto">
                    {switcherThreads.map((t) => (
                      <button
                        key={t.tabKey}
                        type="button"
                        onClick={() => {
                          onSelectThread(t.tabKey);
                          setShowSwitcherDropdown(false);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-[var(--radius-sm)] flex items-center gap-2 text-left text-xs transition-colors cursor-pointer ${
                          t.tabKey === activeThread.tabKey
                            ? "bg-[var(--accent-primary-subtle)] text-[var(--text-primary)] font-semibold"
                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <span className="size-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] text-[var(--text-primary)] text-[10px] font-semibold flex items-center justify-center shrink-0">
                          {getInitials(t.name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate">{t.name}</div>
                          {t.projectName && (
                            <div className="text-[11px] text-[var(--text-tertiary)] truncate">
                              {t.projectName} · {t.roleLabel}
                            </div>
                          )}
                        </div>
                        {t.unreadCount > 0 && (
                          <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--text-pure)] text-[var(--text-inverse)] text-[10px] font-semibold tabular-nums flex items-center justify-center">
                            {t.unreadCount}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          <p className="text-xs text-[var(--text-tertiary)] truncate mt-0.5">
            {subtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <div className="h-7 px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
          <span
            className={`size-2 rounded-full shrink-0 ${statusMeta.dotClass}`}
          />
          <span>{statusMeta.label}</span>
        </div>

        <div className="relative" ref={actionsRef}>
          <button
            type="button"
            onClick={() => setShowActionsMenu((v) => !v)}
            aria-label="Conversation options"
            className="h-8 w-10 rounded-[var(--radius-sm)] bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] hover:border-[var(--border-hover)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <MoreHorizontal size={16} strokeWidth={1.5} />
          </button>

          {showActionsMenu && (
            <div className="absolute right-0 top-full mt-1.5 z-30 w-52 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--modal-bg)] shadow-lg p-1.5 space-y-1 text-xs">
              {hasContextSelected && (
                <button
                  type="button"
                  onClick={() => {
                    onClearContext();
                    setShowActionsMenu(false);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[var(--radius-sm)] flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                >
                  <MessageCircle
                    size={14}
                    strokeWidth={1.5}
                    className="text-[var(--accent-primary)]"
                  />
                  <span>Switch to general chat</span>
                </button>
              )}
              {hasMoreHistory && (
                <button
                  type="button"
                  onClick={() => {
                    onLoadOlder();
                    setShowActionsMenu(false);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[var(--radius-sm)] flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                >
                  <History
                    size={14}
                    strokeWidth={1.5}
                    className="text-[var(--text-secondary)]"
                  />
                  <span>Load older messages</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onRefresh();
                  setShowActionsMenu(false);
                }}
                className="w-full px-2.5 py-1.5 rounded-[var(--radius-sm)] flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
              >
                <RefreshCw
                  size={14}
                  strokeWidth={1.5}
                  className="text-[var(--text-secondary)]"
                />
                <span>Refresh</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
