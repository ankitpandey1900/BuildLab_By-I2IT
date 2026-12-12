"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import type { ActiveWorkspaceThread } from "@/hooks/useMenteeChat";

interface MentorTabsBarProps {
  openTabs: ActiveWorkspaceThread[];
  closedEligibleThreads: ActiveWorkspaceThread[];
  activeTabKey: string | null;
  emptyAddTitle?: string;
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
  emptyAddTitle = "Available contacts",
  onSelectThread,
  onCloseTab,
}) => {
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(
    null
  );
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const openKeys = new Set(openTabs.map((t) => t.tabKey));
  const allContacts = [...closedEligibleThreads, ...openTabs];

  useEffect(() => {
    if (!showAddMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setShowAddMenu(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowAddMenu(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showAddMenu]);

  const toggleMenu = () => {
    if (showAddMenu) {
      setShowAddMenu(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const menuWidth = 272;
      const left = Math.max(
        12,
        Math.min(rect.left, window.innerWidth - menuWidth - 12)
      );
      setMenuPos({ top: rect.bottom + 6, left });
    }
    setShowAddMenu(true);
  };

  return (
    <div className="min-h-11 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] px-4 py-1.5 flex items-center gap-1.5 shrink-0">
      <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 no-scrollbar">
        {openTabs.map((thread) => {
          const isActive = thread.tabKey === activeTabKey;
          const initials = getInitials(thread.name);

          return (
            <div
              key={thread.tabKey}
              role="tab"
              aria-selected={isActive}
              title={
                thread.projectName
                  ? `${thread.name} · ${thread.projectName} (${thread.roleLabel})`
                  : `${thread.name} (${thread.roleLabel})`
              }
              onClick={() => onSelectThread(thread.tabKey)}
              className={`h-8 pl-2.5 pr-2 rounded-[var(--radius-sm)] flex items-center gap-2 shrink-0 cursor-pointer transition-colors border ${
                isActive
                  ? "bg-[var(--accent-primary-subtle)] border-[var(--border-hover)]"
                  : "border-transparent hover:bg-[var(--bg-surface-hover)]"
              }`}
            >
              <div className="relative shrink-0">
                {thread.image ? (
                  <img
                    src={thread.image}
                    alt={thread.name}
                    className="size-5 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="size-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] text-[var(--text-primary)] text-[10px] font-semibold flex items-center justify-center shrink-0">
                    {initials}
                  </span>
                )}
                {thread.isOnline && (
                  <span
                    title="Online"
                    className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-surface)]"
                  />
                )}
              </div>

              <span
                className={`text-xs max-w-[140px] truncate ${
                  isActive
                    ? "font-semibold text-[var(--text-primary)]"
                    : "font-medium text-[var(--text-secondary)]"
                }`}
              >
                {thread.name}
              </span>

              {thread.unreadCount > 0 && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--text-pure)] text-[var(--text-inverse)] text-[10px] font-semibold tabular-nums flex items-center justify-center">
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
                className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)] p-0.5 rounded transition-colors cursor-pointer"
              >
                <X size={14} strokeWidth={1.5} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Contact picker (+) */}
      {allContacts.length > 0 && (
        <div className="shrink-0">
          <button
            ref={buttonRef}
            type="button"
            onClick={toggleMenu}
            title="Show available contacts"
            aria-label="Show available contacts"
            aria-expanded={showAddMenu}
            className="size-8 rounded-[var(--radius-sm)] bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Plus size={14} strokeWidth={1.5} />
          </button>

          {showAddMenu && menuPos && (
            <div
              ref={menuRef}
              style={{ top: menuPos.top, left: menuPos.left }}
              className="fixed z-50 w-[272px] max-h-80 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--modal-bg)] shadow-xl p-1.5 space-y-1"
            >
              <div className="px-2 py-1 text-xs font-medium text-[var(--text-tertiary)]">
                {emptyAddTitle}
              </div>
              {allContacts.map((t) => {
                const isOpen = openKeys.has(t.tabKey);
                const isCurrent = t.tabKey === activeTabKey;
                return (
                  <button
                    key={t.tabKey}
                    type="button"
                    onClick={() => {
                      onSelectThread(t.tabKey);
                      setShowAddMenu(false);
                    }}
                    className={`w-full px-2 py-1.5 rounded-[var(--radius-sm)] flex items-center gap-2.5 text-left text-xs transition-colors cursor-pointer ${
                      isCurrent
                        ? "bg-[var(--accent-primary-subtle)] text-[var(--text-primary)] font-medium"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                    }`}
                  >
                    <div className="relative shrink-0">
                      {t.image ? (
                        <img
                          src={t.image}
                          alt={t.name}
                          className="size-6 rounded-full object-cover"
                        />
                      ) : (
                        <span className="size-6 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] text-[var(--text-primary)] text-[10px] font-semibold flex items-center justify-center">
                          {getInitials(t.name)}
                        </span>
                      )}
                      {t.isOnline && (
                        <span className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-[var(--modal-bg)]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="truncate">{t.name}</div>
                      <div className="text-[11px] text-[var(--text-tertiary)] truncate">
                        {t.roleLabel}
                        {t.projectName ? ` · ${t.projectName}` : ""}
                      </div>
                    </div>

                    {t.unreadCount > 0 ? (
                      <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--text-pure)] text-[var(--text-inverse)] text-[10px] font-semibold tabular-nums flex items-center justify-center shrink-0">
                        {t.unreadCount > 9 ? "9+" : t.unreadCount}
                      </span>
                    ) : isCurrent ? (
                      <Check
                        size={14}
                        strokeWidth={1.75}
                        className="text-[var(--accent-primary)] shrink-0"
                      />
                    ) : isOpen ? (
                      <span className="text-[10px] text-[var(--text-tertiary)] shrink-0">
                        Open
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
