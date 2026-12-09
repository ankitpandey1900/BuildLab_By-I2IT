"use client";

import React, { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import type { ChatMentorTabDTO } from "@/lib/services/chat-types";

interface MentorTabsBarProps {
  openTabs: ChatMentorTabDTO[];
  closedEligibleMentors: ChatMentorTabDTO[];
  activeMentorId: string | null;
  onSelectMentor: (mentorId: string) => void;
  onCloseTab: (mentorId: string) => void;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "M";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const MentorTabsBar: React.FC<MentorTabsBarProps> = ({
  openTabs,
  closedEligibleMentors,
  activeMentorId,
  onSelectMentor,
  onCloseTab,
}) => {
  const [showAddMenu, setShowAddMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showAddMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowAddMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showAddMenu]);

  return (
    <div className="min-h-[44px] bg-[#111114] border-b border-[#29292f] px-[18px] py-[5px] flex items-center gap-[6px] overflow-x-auto shrink-0">
      {openTabs.map((mentor) => {
        const isActive = mentor.id === activeMentorId;
        const initials = getInitials(mentor.name);

        return (
          <div
            key={mentor.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelectMentor(mentor.id)}
            className={`h-[34px] pl-[10px] pr-[9px] py-[7px] rounded-[7px] flex items-center gap-[8px] shrink-0 cursor-pointer transition-colors ${
              isActive
                ? "bg-[#22202b] border border-[#49405e]"
                : "border border-transparent hover:bg-[#19191f]"
            }`}
          >
            {mentor.image ? (
              <img
                src={mentor.image}
                alt={mentor.name}
                className="size-[19px] rounded-full object-cover shrink-0"
              />
            ) : (
              <span className="size-[19px] rounded-full bg-[#29243c] text-[#ddd6fe] text-[8px] font-semibold flex items-center justify-center shrink-0">
                {initials}
              </span>
            )}

            <span
              className={`text-[11px] max-w-[120px] truncate ${
                isActive
                  ? "font-semibold text-[#f4f4f5]"
                  : "font-medium text-[#b4b4bc]"
              }`}
            >
              {mentor.name}
            </span>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(mentor.id);
              }}
              aria-label={`Close ${mentor.name} tab`}
              className="text-[#a1a1aa] hover:text-[#f4f4f5] p-0.5 rounded cursor-pointer"
            >
              <X size={12} />
            </button>
          </div>
        );
      })}

      {/* Add / Reopen Mentor Tab Button */}
      <div className="relative shrink-0" ref={menuRef}>
        <button
          type="button"
          onClick={() => setShowAddMenu((v) => !v)}
          disabled={closedEligibleMentors.length === 0}
          title={
            closedEligibleMentors.length > 0
              ? "Open another eligible mentor tab"
              : "All eligible mentor tabs are open"
          }
          aria-label="Open mentor tab"
          className="size-[30px] rounded-[7px] bg-[#19191f] text-[#a1a1aa] hover:text-[#f4f4f5] flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Plus size={14} />
        </button>

        {showAddMenu && closedEligibleMentors.length > 0 && (
          <div className="absolute left-0 top-full mt-1.5 z-30 w-56 rounded-[8px] border border-[#29292f] bg-[#18181b] shadow-xl p-1.5 space-y-1">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#71717a]">
              Eligible Mentors
            </div>
            {closedEligibleMentors.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSelectMentor(m.id);
                  setShowAddMenu(false);
                }}
                className="w-full px-2 py-1.5 rounded-[6px] flex items-center gap-2 text-left text-[11px] text-[#f4f4f5] hover:bg-[#22202b] cursor-pointer"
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

      <span className="hidden sm:inline text-[10px] text-[#71717a] ml-1 whitespace-nowrap">
        Mentor workspaces stay open independently
      </span>
    </div>
  );
};
