"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  MoreHorizontal,
  RefreshCw,
  History,
  MessageCircle,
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
      if (actionsRef.current && !actionsRef.current.contains(e.target as Node)) {
        setShowActionsMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const initials = getInitials(activeThread.name);
  const subtitle = activeThread.projectName
    ? `${activeThread.roleLabel}  ·  ${activeThread.projectName}`
    : activeThread.roleLabel;

  return (
    <div className="min-h-[70px] bg-[#111114] border-b border-[#29292f] px-[22px] py-3 flex items-center justify-between gap-[12px] shrink-0">
      <div className="flex items-center gap-[12px] min-w-0">
        <div className="relative shrink-0">
          {activeThread.image ? (
            <img
              src={activeThread.image}
              alt={activeThread.name}
              className="size-[38px] rounded-full object-cover shrink-0 border border-[#29292f]"
            />
          ) : (
            <div className="size-[38px] rounded-full bg-[#29243c] flex items-center justify-center shrink-0">
              <span className="text-[12px] font-semibold text-[#ddd6fe]">
                {initials}
              </span>
            </div>
          )}
          <span
            title={activeThread.isOnline ? "Online" : "Offline"}
            className={`absolute bottom-0 right-0 size-2.5 rounded-full ring-2 ring-[#111114] ${
              activeThread.isOnline ? "bg-emerald-400" : "bg-zinc-600"
            }`}
          />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-[13px] font-semibold text-[#f4f4f5] truncate">
              {activeThread.name}
            </h3>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1b1b22] border border-[#29292f] text-[#c4b5fd] capitalize shrink-0">
              {activeThread.roleLabel}
            </span>
            {switcherThreads.length > 1 && (
              <div className="relative" ref={switchRef}>
                <button
                  type="button"
                  onClick={() => setShowSwitcherDropdown((v) => !v)}
                  title="Switch conversation"
                  aria-label="Switch conversation"
                  className="size-[24px] rounded-[6px] bg-[#1b1b22] border border-[#29292f] flex items-center justify-center text-[#c4b5fd] hover:border-[#49405e] cursor-pointer"
                >
                  <ChevronDown size={13} />
                </button>
                {showSwitcherDropdown && (
                  <div className="absolute left-0 top-full mt-1.5 z-30 w-64 rounded-[8px] border border-[#29292f] bg-[#18181b] shadow-xl p-1.5 space-y-1 max-h-72 overflow-y-auto">
                    {switcherThreads.map((t) => (
                      <button
                        key={t.tabKey}
                        type="button"
                        onClick={() => {
                          onSelectThread(t.tabKey);
                          setShowSwitcherDropdown(false);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-[6px] flex items-center gap-2 text-left text-[11px] cursor-pointer ${
                          t.tabKey === activeThread.tabKey
                            ? "bg-[#22202b] text-[#f4f4f5] font-semibold"
                            : "text-[#b4b4bc] hover:bg-[#1f1f26]"
                        }`}
                      >
                        <span className="size-5 rounded-full bg-[#29243c] text-[#ddd6fe] text-[9px] font-semibold flex items-center justify-center shrink-0">
                          {getInitials(t.name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate">{t.name}</div>
                          {t.projectName && (
                            <div className="text-[9px] text-[#71717a] truncate">
                              {t.projectName} · {t.roleLabel}
                            </div>
                          )}
                        </div>
                        {t.unreadCount > 0 && (
                          <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#8b5cf6] text-white text-[9px] font-semibold flex items-center justify-center">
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
          <p className="text-[10px] text-[#a1a1aa] truncate mt-[2px]">
            {subtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-[10px] shrink-0">
        <div
          className={`h-[26px] px-[10px] rounded-[13px] flex items-center justify-center text-[11px] font-medium whitespace-nowrap ${
            activeThread.isOnline
              ? "bg-[#10251d] text-[#6ee7b7]"
              : connectionStatus === "connected"
              ? "bg-[#18181b] border border-[#29292f] text-[#a1a1aa]"
              : "bg-zinc-800 text-[#a1a1aa]"
          }`}
        >
          {activeThread.isOnline
            ? "● Online"
            : connectionStatus === "connected"
            ? "○ Away"
            : connectionStatus === "http"
            ? "● HTTP Mode"
            : "○ Disconnected"}
        </div>

        <div className="relative" ref={actionsRef}>
          <button
            type="button"
            onClick={() => setShowActionsMenu((v) => !v)}
            aria-label="Conversation options"
            className="h-[34px] w-[50px] rounded-[8px] bg-[#18181b] border border-[#29292f] hover:border-[#3f3f4a] flex items-center justify-center text-[#a1a1aa] hover:text-[#f4f4f5] cursor-pointer"
          >
            <MoreHorizontal size={16} />
          </button>

          {showActionsMenu && (
            <div className="absolute right-0 top-full mt-1.5 z-30 w-52 rounded-[8px] border border-[#29292f] bg-[#18181b] shadow-xl p-1.5 space-y-1 text-[11px]">
              {hasContextSelected && (
                <button
                  type="button"
                  onClick={() => {
                    onClearContext();
                    setShowActionsMenu(false);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[6px] flex items-center gap-2 text-left text-[#f4f4f5] hover:bg-[#22202b] cursor-pointer"
                >
                  <MessageCircle size={13} className="text-[#c4b5fd]" />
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
                  className="w-full px-2.5 py-1.5 rounded-[6px] flex items-center gap-2 text-left text-[#f4f4f5] hover:bg-[#22202b] cursor-pointer"
                >
                  <History size={13} className="text-[#a1a1aa]" />
                  <span>Load older messages</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onRefresh();
                  setShowActionsMenu(false);
                }}
                className="w-full px-2.5 py-1.5 rounded-[6px] flex items-center gap-2 text-left text-[#f4f4f5] hover:bg-[#22202b] cursor-pointer"
              >
                <RefreshCw size={13} className="text-[#a1a1aa]" />
                <span>Refresh workspace</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
