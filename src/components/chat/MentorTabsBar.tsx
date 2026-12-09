"use client";

import React, { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import type { ActiveWorkspaceThread } from "@/hooks/useMenteeChat";

interface MentorTabsBarProps {
  openTabs: ActiveWorkspaceThread[];
  closedEligibleThreads: ActiveWorkspaceThread[];
  activeTabKey: string | null;
  emptyAddTitle?: string;
  helperText?: string;
  onSelectThread: (tabKey: string) => void;
  onCloseTab: (tabKey: string) => void;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const MentorTabsBar: React.FC<MentorTabsBarProps> = ({
  openTabs,
  closedEligibleThreads,
  activeTabKey,
  emptyAddTitle = "Eligible contacts",
  helperText = "Workspaces stay open independently",
  onSelectThread,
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
      {openTabs.map((thread) => {
        const isActive = thread.tabKey === activeTabKey;
        const initials = getInitials(thread.name);

        return (
          <div
            key={thread.tabKey}
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelectThread(thread.tabKey)}
            className={`h-[34px] pl-[10px] pr-[9px] py-[7px] rounded-[7px] flex items-center gap-[8px] shrink-0 cursor-pointer transition-colors ${
              isActive
                ? "bg-[#22202b] border border-[#49405e]"
                : "border border-transparent hover:bg-[#19191f]"
            }`}
          >
            <div className="relative shrink-0">
              {thread.image ? (
                <img
                  src={thread.image}
                  alt={thread.name}
                  className="size-[19px] rounded-full object-cover shrink-0"
                />
              ) : (
                <span className="size-[19px] rounded-full bg-[#29243c] text-[#ddd6fe] text-[8px] font-semibold flex items-center justify-center shrink-0">
                  {initials}
                </span>
              )}
              {thread.isOnline && (
                <span
                  title="Online"
                  className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full bg-emerald-400 ring-2 ring-[#111114]"
                />
              )}
            </div>

            <span
              className={`text-[11px] max-w-[140px] truncate ${
                isActive
                  ? "font-semibold text-[#f4f4f5]"
                  : "font-medium text-[#b4b4bc]"
              }`}
            >
              {thread.name}
            </span>

            {thread.unreadCount > 0 && (
              <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#8b5cf6] text-white text-[9px] font-semibold flex items-center justify-center">
                {thread.unreadCount > 9 ? "9+" : thread.unreadCount}
              </span>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(thread.tabKey);
              }}
              aria-label={`Close ${thread.name} tab`}
              className="text-[#a1a1aa] hover:text-[#f4f4f5] p-0.5 rounded cursor-pointer"
            >
              <X size={12} />
            </button>
          </div>
        );
      })}

      {/* Add / Reopen Tab Button */}
      <div className="relative shrink-0" ref={menuRef}>
        <button
          type="button"
          onClick={() => setShowAddMenu((v) => !v)}
          disabled={closedEligibleThreads.length === 0}
          title={
            closedEligibleThreads.length > 0
              ? "Open another conversation tab"
              : "All conversation tabs are open"
          }
          aria-label="Open conversation tab"
          className="size-[30px] rounded-[7px] bg-[#19191f] text-[#a1a1aa] hover:text-[#f4f4f5] flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Plus size={14} />
        </button>

        {showAddMenu && closedEligibleThreads.length > 0 && (
          <div className="absolute left-0 top-full mt-1.5 z-30 w-60 rounded-[8px] border border-[#29292f] bg-[#18181b] shadow-xl p-1.5 space-y-1">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#71717a]">
              {emptyAddTitle}
            </div>
            {closedEligibleThreads.map((t) => (
              <button
                key={t.tabKey}
                type="button"
                onClick={() => {
                  onSelectThread(t.tabKey);
                  setShowAddMenu(false);
                }}
                className="w-full px-2 py-1.5 rounded-[6px] flex items-center gap-2 text-left text-[11px] text-[#f4f4f5] hover:bg-[#22202b] cursor-pointer"
              >
                <span className="size-5 rounded-full bg-[#29243c] text-[#ddd6fe] text-[9px] font-semibold flex items-center justify-center shrink-0">
                  {getInitials(t.name)}
                </span>
                <span className="flex-1 truncate">{t.name}</span>
                {t.projectName && (
                  <span className="text-[9px] text-[#71717a] truncate max-w-[80px]">
                    {t.projectName}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <span className="hidden sm:inline text-[10px] text-[#71717a] ml-1 whitespace-nowrap">
        {helperText}
      </span>
    </div>
  );
};
