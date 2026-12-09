"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, MoreHorizontal, RefreshCw, History, MessageCircle } from "lucide-react";
import type { ChatMentorTabDTO } from "@/lib/services/chat-types";
import { getInitials } from "@/components/chat/MentorTabsBar";
import type { SocketConnectionStatus } from "@/hooks/useMenteeChat";

interface ConversationHeaderProps {
  activeMentor: ChatMentorTabDTO;
  allMentors: ChatMentorTabDTO[];
  connectionStatus: SocketConnectionStatus;
  hasContextSelected: boolean;
  hasMoreHistory: boolean;
  onSelectMentor: (mentorId: string) => void;
  onClearContext: () => void;
  onLoadOlder: () => void;
  onRefresh: () => void;
}

export const ConversationHeader: React.FC<ConversationHeaderProps> = ({
  activeMentor,
  allMentors,
  connectionStatus,
  hasContextSelected,
  hasMoreHistory,
  onSelectMentor,
  onClearContext,
  onLoadOlder,
  onRefresh,
}) => {
  const [showMentorDropdown, setShowMentorDropdown] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const switchRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (switchRef.current && !switchRef.current.contains(e.target as Node)) {
        setShowMentorDropdown(false);
      }
      if (actionsRef.current && !actionsRef.current.contains(e.target as Node)) {
        setShowActionsMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const initials = getInitials(activeMentor.name);

  return (
    <div className="min-h-[70px] bg-[#111114] border-b border-[#29292f] px-[22px] py-3 flex items-center justify-between gap-[12px] shrink-0">
      <div className="flex items-center gap-[12px] min-w-0">
        {activeMentor.image ? (
          <img
            src={activeMentor.image}
            alt={activeMentor.name}
            className="size-[38px] rounded-full object-cover shrink-0 border border-[#29292f]"
          />
        ) : (
          <div className="size-[38px] rounded-full bg-[#29243c] flex items-center justify-center shrink-0">
            <span className="text-[12px] font-semibold text-[#ddd6fe]">
              {initials}
            </span>
          </div>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-[13px] font-semibold text-[#f4f4f5] truncate">
              {activeMentor.name}
            </h3>
            {allMentors.length > 1 && (
              <div className="relative" ref={switchRef}>
                <button
                  type="button"
                  onClick={() => setShowMentorDropdown((v) => !v)}
                  title="Switch mentor conversation"
                  aria-label="Switch mentor"
                  className="size-[24px] rounded-[6px] bg-[#1b1b22] border border-[#29292f] flex items-center justify-center text-[#c4b5fd] hover:border-[#49405e] cursor-pointer"
                >
                  <ChevronDown size={13} />
                </button>
                {showMentorDropdown && (
                  <div className="absolute left-0 top-full mt-1.5 z-30 w-56 rounded-[8px] border border-[#29292f] bg-[#18181b] shadow-xl p-1.5 space-y-1">
                    {allMentors.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onSelectMentor(m.id);
                          setShowMentorDropdown(false);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-[6px] flex items-center gap-2 text-left text-[11px] cursor-pointer ${
                          m.id === activeMentor.id
                            ? "bg-[#22202b] text-[#f4f4f5] font-semibold"
                            : "text-[#b4b4bc] hover:bg-[#1f1f26]"
                        }`}
                      >
                        <span className="size-5 rounded-full bg-[#29243c] text-[#ddd6fe] text-[9px] font-semibold flex items-center justify-center shrink-0">
                          {getInitials(m.name)}
                        </span>
                        <span className="truncate">{m.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          <p className="text-[10px] text-[#a1a1aa] truncate mt-[2px]">
            Project Maintainer &nbsp;·&nbsp; Shared open task mentor
          </p>
        </div>
      </div>

      <div className="flex items-center gap-[10px] shrink-0">
        <div
          className={`h-[26px] px-[10px] rounded-[13px] flex items-center justify-center text-[11px] font-medium whitespace-nowrap ${
            connectionStatus === "connected"
              ? "bg-[#10251d] text-[#6ee7b7]"
              : "bg-zinc-800 text-[#a1a1aa]"
          }`}
        >
          {connectionStatus === "connected" ? "● Active" : "○ Offline"}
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
