"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FolderGit2,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
} from "lucide-react";
import type {
  ChatMentorProjectDTO,
  ChatOwnerProjectDTO,
  ChatSidebarProjectDTO,
  ChatSidebarTaskDTO,
} from "@/lib/services/chat-types";
import type {
  ActiveWorkspaceThread,
  SelectedTaskContext,
} from "@/hooks/useMenteeChat";

interface ChatSidebarProps {
  activeThread: ActiveWorkspaceThread | null;
  projects: ChatSidebarProjectDTO[];
  ownerProjects: ChatOwnerProjectDTO[];
  mentorProjects: ChatMentorProjectDTO[];
  selectedContext: SelectedTaskContext | null;
  currentUserId: string;
  onSelectTask: (task: SelectedTaskContext | null) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

interface SidebarTaskProjectGroup {
  id: string;
  name: string;
  tasks: ChatSidebarTaskDTO[];
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  activeThread,
  projects,
  ownerProjects,
  mentorProjects,
  selectedContext,
  currentUserId,
  onSelectTask,
  collapsed,
  onToggleCollapse,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedProjectIds, setExpandedProjectIds] = useState<
    Record<string, boolean>
  >({});

  const toggleProject = (projectId: string) => {
    setExpandedProjectIds((prev) => ({
      ...prev,
      [projectId]: !(prev[projectId] ?? true),
    }));
  };

  // Derive ALL projects & tasks shared with the currently selected contact across all scopes
  const contactTaskGroups = useMemo<SidebarTaskProjectGroup[]>(() => {
    if (!activeThread) return [];

    const groupMap = new Map<
      string,
      { id: string; name: string; tasks: ChatSidebarTaskDTO[]; seenTaskIds: Set<string> }
    >();

    const addTask = (projectId: string, projectName: string, task: ChatSidebarTaskDTO) => {
      let group = groupMap.get(projectId);
      if (!group) {
        group = { id: projectId, name: projectName, tasks: [], seenTaskIds: new Set() };
        groupMap.set(projectId, group);
      }
      if (group.seenTaskIds.has(task.id)) return;
      group.seenTaskIds.add(task.id);
      group.tasks.push(task);
    };

    for (const p of projects) {
      for (const t of p.tasks) {
        if (t.mentor?.id === activeThread.id) {
          addTask(p.id, p.name, t);
        }
      }
    }

    for (const p of ownerProjects) {
      for (const t of p.tasks ?? []) {
        if (
          t.assignee?.id === activeThread.id ||
          (t.assignee?.id === currentUserId && t.mentor?.id === activeThread.id)
        ) {
          addTask(p.id, p.name, t);
        }
      }
    }

    for (const p of mentorProjects) {
      for (const t of p.tasks) {
        if (
          t.assignee?.id === activeThread.id ||
          (t.assignee?.id === currentUserId && t.mentor?.id === activeThread.id)
        ) {
          addTask(p.id, p.name, t);
        }
      }
    }

    return Array.from(groupMap.values()).map(({ id, name, tasks }) => ({
      id,
      name,
      tasks,
    }));
  }, [activeThread, currentUserId, projects, mentorProjects, ownerProjects]);

  const q = searchQuery.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    if (!q) return contactTaskGroups;
    return contactTaskGroups
      .map((group) => {
        const projectMatch = group.name.toLowerCase().includes(q);
        const matchingTasks = projectMatch
          ? group.tasks
          : group.tasks.filter(
              (t) =>
                t.title.toLowerCase().includes(q) ||
                t.status.toLowerCase().includes(q)
            );
        if (!projectMatch && matchingTasks.length === 0) return null;
        return { ...group, tasks: matchingTasks };
      })
      .filter((g): g is SidebarTaskProjectGroup => g !== null);
  }, [contactTaskGroups, q]);

  if (collapsed) {
    return (
      <aside className="w-full h-11 lg:w-12 lg:h-full shrink-0 bg-[var(--bg-surface)] border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] flex items-center justify-between lg:flex-col lg:justify-start px-4 lg:px-0 lg:py-4 gap-3 overflow-hidden">
        <span className="lg:hidden text-xs font-medium text-[var(--text-secondary)] truncate">
          {activeThread ? `Assigned tasks · ${activeThread.name}` : "Assigned tasks"}
        </span>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand sidebar"
          aria-label="Expand sidebar"
          className="size-8 rounded-[var(--radius-sm)] bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)] transition-colors cursor-pointer shrink-0"
        >
          <PanelLeftOpen size={16} strokeWidth={1.5} />
        </button>
      </aside>
    );
  }

  return (
    <aside className="w-full lg:w-72 lg:h-full max-h-[210px] sm:max-h-[250px] lg:max-h-none shrink-0 bg-[var(--bg-surface)] border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] flex flex-col min-h-0 overflow-hidden">
      {/* Sidebar header */}
      <div className="h-16 px-4 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] leading-tight">
            Assigned tasks
          </h2>
          <p className="text-xs text-[var(--text-tertiary)] mt-0.5 truncate">
            {activeThread
              ? `${activeThread.name}`
              : "Select a contact tab above"}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
          className="size-8 shrink-0 rounded-[var(--radius-sm)] bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)] transition-colors cursor-pointer"
        >
          <PanelLeftClose size={16} strokeWidth={1.5} />
        </button>
      </div>

      {/* Pinned search bar */}
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center gap-2 shrink-0">
        <label className="relative flex-1 flex items-center gap-2 h-9 px-3 rounded-[var(--radius-sm)] bg-[var(--input-bg)] border border-[var(--border-default)] focus-within:border-[var(--border-focus)] transition-colors">
          <Search
            size={14}
            strokeWidth={1.5}
            className="text-[var(--text-tertiary)] shrink-0"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks"
            className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none"
          />
        </label>
        {selectedContext && (
          <button
            type="button"
            onClick={() => onSelectTask(null)}
            className="text-xs font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      {/* Scrollable assigned tasks list */}
      <div className="p-4 flex-1 min-h-0 overflow-y-auto flex flex-col gap-3">
        {!activeThread ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 text-center space-y-1">
            <p className="text-xs font-medium text-[var(--text-primary)]">
              No contact selected
            </p>
            <p className="text-xs text-[var(--text-tertiary)] leading-relaxed">
              Select a contact from the tabs above to view their assigned tasks.
            </p>
          </div>
        ) : filteredGroups.length === 0 ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 text-center space-y-1">
            <p className="text-xs font-medium text-[var(--text-primary)]">
              {q ? "No matching tasks" : "No assigned tasks"}
            </p>
            <p className="text-xs text-[var(--text-tertiary)] leading-relaxed">
              {q
                ? "Try a different task or project name."
                : `${activeThread.name} has no assigned tasks linked to this thread.`}
            </p>
          </div>
        ) : (
          filteredGroups.map((group) => {
            const isExpanded = expandedProjectIds[group.id] ?? true;

            return (
              <div key={group.id} className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => toggleProject(group.id)}
                  className="h-8 px-2 rounded-[var(--radius-sm)] flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] transition-colors text-left cursor-pointer"
                >
                  <span className="text-[var(--text-tertiary)] shrink-0">
                    {isExpanded ? (
                      <ChevronDown size={14} strokeWidth={1.5} />
                    ) : (
                      <ChevronRight size={14} strokeWidth={1.5} />
                    )}
                  </span>
                  <FolderGit2
                    size={14}
                    strokeWidth={1.5}
                    className="text-[var(--text-secondary)] shrink-0"
                  />
                  <span className="flex-1 min-w-0 truncate text-xs font-semibold text-[var(--text-primary)]">
                    {group.name}
                  </span>
                  <span className="text-xs font-medium text-[var(--text-tertiary)] tabular-nums shrink-0">
                    {group.tasks.length}
                  </span>
                </button>

                {isExpanded &&
                  group.tasks.map((task) => {
                    const isSelected =
                      selectedContext?.taskId === task.id &&
                      selectedContext?.projectId === group.id;

                    const mentorIdForTask =
                      task.mentor?.id ??
                      (task.assignee?.id === activeThread.id
                        ? currentUserId
                        : activeThread.id);

                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() =>
                          onSelectTask({
                            projectId: group.id,
                            projectName: group.name,
                            taskId: task.id,
                            taskTitle: task.title,
                            mentorId: mentorIdForTask,
                            assigneeId: task.assignee?.id,
                          })
                        }
                        title={
                          task.description
                            ? `${task.title} — ${task.description}`
                            : task.title
                        }
                        className={`ml-2 pl-4 pr-2.5 py-2 rounded-[var(--radius-sm)] flex items-center gap-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[var(--accent-primary-subtle)] text-[var(--text-primary)] font-medium"
                            : "hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)]"
                        }`}
                      >
                        <span
                          className={`size-1.5 rounded-full shrink-0 ${
                            isSelected
                              ? "bg-[var(--accent-primary)]"
                              : "bg-[var(--text-tertiary)]"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs">{task.title}</div>
                          <div className="text-[11px] text-[var(--text-tertiary)] capitalize truncate">
                            {task.status.replace(/_/g, " ")}
                          </div>
                        </div>
                      </button>
                    );
                  })}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
