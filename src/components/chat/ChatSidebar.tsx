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
  ChatParticipantConversationDTO,
  ChatSidebarProjectDTO,
} from "@/lib/services/chat-types";
import type {
  ChatWorkspaceMode,
  SelectedTaskContext,
} from "@/hooks/useMenteeChat";
import { getInitials } from "@/components/chat/MentorTabsBar";

interface ChatSidebarProps {
  workspaceMode: ChatWorkspaceMode;
  projects: ChatSidebarProjectDTO[];
  ownerProjects: ChatOwnerProjectDTO[];
  mentorProjects: ChatMentorProjectDTO[];
  directConversations: ChatParticipantConversationDTO[];
  activeTabKey: string | null;
  selectedContext: SelectedTaskContext | null;
  currentUserId: string;
  onSelectTask: (task: SelectedTaskContext | null) => void;
  onSelectThread: (tabKey: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  workspaceMode,
  projects,
  ownerProjects,
  mentorProjects,
  directConversations,
  activeTabKey,
  selectedContext,
  currentUserId,
  onSelectTask,
  onSelectThread,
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

  const q = searchQuery.trim().toLowerCase();

  const filteredMenteeProjects = useMemo(() => {
    if (!q) return projects;
    return projects
      .map((project) => {
        const projectMatch = project.name.toLowerCase().includes(q);
        const matchingTasks = projectMatch
          ? project.tasks
          : project.tasks.filter(
              (t) =>
                t.title.toLowerCase().includes(q) ||
                Boolean(t.mentor?.name.toLowerCase().includes(q))
            );
        if (!projectMatch && matchingTasks.length === 0) return null;
        return { ...project, tasks: matchingTasks };
      })
      .filter((p): p is ChatSidebarProjectDTO => p !== null);
  }, [projects, q]);

  const filteredOwnerProjects = useMemo(() => {
    if (!q) return ownerProjects;
    return ownerProjects
      .map((project) => {
        const projectMatch = project.name.toLowerCase().includes(q);
        const matchingMembers = projectMatch
          ? project.members
          : project.members.filter(
              (m) =>
                m.name.toLowerCase().includes(q) ||
                m.roleLabel.toLowerCase().includes(q)
            );
        if (!projectMatch && matchingMembers.length === 0) return null;
        return { ...project, members: matchingMembers };
      })
      .filter((p): p is ChatOwnerProjectDTO => p !== null);
  }, [ownerProjects, q]);

  const filteredMentorProjects = useMemo(() => {
    if (!q) return mentorProjects;
    return mentorProjects
      .map((project) => {
        const projectMatch = project.name.toLowerCase().includes(q);
        const matchingAssignees = projectMatch
          ? project.assignees
          : project.assignees.filter(
              (a) =>
                a.name.toLowerCase().includes(q) ||
                a.roleLabel.toLowerCase().includes(q) ||
                Boolean(
                  a.assignedTasks?.some((t) =>
                    t.title.toLowerCase().includes(q)
                  )
                )
            );
        if (!projectMatch && matchingAssignees.length === 0) return null;
        return { ...project, assignees: matchingAssignees };
      })
      .filter((p): p is ChatMentorProjectDTO => p !== null);
  }, [mentorProjects, q]);

  const filteredDirect = useMemo(() => {
    if (!q) return directConversations;
    return directConversations.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.roleLabel.toLowerCase().includes(q) ||
        Boolean(c.projectName?.toLowerCase().includes(q))
    );
  }, [directConversations, q]);

  const headerMeta =
    workspaceMode === "owner"
      ? {
          title: "Projects & members",
          subtitle: "Chat with any member of your projects",
          placeholder: "Search projects, members, or roles...",
          sectionLabel: "OWNED PROJECTS",
        }
      : workspaceMode === "mentor"
      ? {
          title: "Mentored projects",
          subtitle: "Chat with every assignee in projects you mentor",
          placeholder: "Search projects, assignees, or tasks...",
          sectionLabel: "MENTORED WORKSPACES",
        }
      : workspaceMode === "direct"
      ? {
          title: "Project messages",
          subtitle: "Direct owner & project mentor conversations",
          placeholder: "Search project conversations...",
          sectionLabel: "ACTIVE THREADS",
        }
      : {
          title: "Projects & tasks",
          subtitle: "Switch context without leaving chat",
          placeholder: "Search projects and tasks...",
          sectionLabel: "YOUR WORKSPACES",
        };

  if (collapsed) {
    return (
      <aside className="w-12 shrink-0 bg-[#111114] border-r border-[#29292f] flex flex-col items-center py-4 gap-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand sidebar"
          aria-label="Expand sidebar"
          className="size-[30px] rounded-[7px] bg-[#24212e] border border-[#514166] flex items-center justify-center text-[#c4b5fd] hover:opacity-90 cursor-pointer"
        >
          <PanelLeftOpen size={15} />
        </button>
      </aside>
    );
  }

  return (
    <aside className="w-full lg:w-[360px] shrink-0 bg-[#111114] border-b lg:border-b-0 lg:border-r border-[#29292f] flex flex-col max-h-[340px] lg:max-h-none overflow-hidden">
      {/* Sidebar header */}
      <div className="h-[66px] px-[18px] bg-[#111114] border-b border-[#29292f] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[#f4f4f5] leading-tight">
            {headerMeta.title}
          </h2>
          <p className="text-[10px] text-[#a1a1aa] mt-[3px] truncate">
            {headerMeta.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
          className="size-[30px] shrink-0 rounded-[7px] bg-[#24212e] border border-[#514166] flex items-center justify-center text-[#c4b5fd] hover:opacity-90 cursor-pointer"
        >
          <PanelLeftClose size={15} />
        </button>
      </div>

      {/* Search & body */}
      <div className="p-[18px] flex-1 overflow-y-auto flex flex-col gap-[10px]">
        <label className="relative flex items-center gap-[8px] h-[36px] px-[10px] rounded-[8px] bg-[#18181b] border border-[#29292f] focus-within:border-[#514166] shrink-0">
          <Search size={14} className="text-[#a1a1aa] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={headerMeta.placeholder}
            className="w-full bg-transparent text-[11px] text-[#f4f4f5] placeholder:text-[#a1a1aa] outline-none"
          />
        </label>

        <div className="flex items-center justify-between pt-1">
          <span className="text-[10px] font-semibold tracking-wide text-[#71717a] uppercase">
            {headerMeta.sectionLabel}
          </span>
          {selectedContext && (
            <button
              type="button"
              onClick={() => onSelectTask(null)}
              className="text-[10px] text-[#c4b5fd] hover:underline cursor-pointer"
            >
              General chat
            </button>
          )}
        </div>

        {/* OWNER MODE */}
        {workspaceMode === "owner" &&
          (filteredOwnerProjects.length === 0 ? (
            <div className="rounded-[8px] border border-[#29292f] bg-[#18181b]/60 p-4 text-center space-y-1">
              <p className="text-[11px] font-medium text-[#f4f4f5]">
                {ownerProjects.length === 0
                  ? "No owned projects"
                  : "No matching projects or members"}
              </p>
              <p className="text-[10px] text-[#71717a] leading-relaxed">
                {ownerProjects.length === 0
                  ? "Projects you own appear here so you can message all members directly."
                  : "Try a different project, member, or role keyword."}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-[12px]">
              {filteredOwnerProjects.map((project) => {
                const isExpanded = expandedProjectIds[project.id] ?? true;

                return (
                  <div key={project.id} className="flex flex-col gap-[4px]">
                    <button
                      type="button"
                      onClick={() => toggleProject(project.id)}
                      className="h-[34px] px-[8px] rounded-[6px] flex items-center gap-[8px] hover:bg-[#18181b] transition-colors text-left cursor-pointer"
                    >
                      <span className="text-[#a1a1aa] shrink-0">
                        {isExpanded ? (
                          <ChevronDown size={13} />
                        ) : (
                          <ChevronRight size={13} />
                        )}
                      </span>
                      <FolderGit2 size={13} className="text-[#c4b5fd] shrink-0" />
                      <span className="flex-1 min-w-0 truncate text-[11px] font-semibold text-[#f4f4f5]">
                        {project.name}
                      </span>
                      <span className="text-[10px] font-medium text-[#a1a1aa] shrink-0">
                        {project.members.length}
                      </span>
                    </button>

                    {isExpanded &&
                      (project.members.length === 0 ? (
                        <p className="pl-7 py-1 text-[10px] text-[#71717a]">
                          No members joined this project yet.
                        </p>
                      ) : (
                        project.members.map((member) => {
                          const key = `owner:${project.id}:${member.id}`;
                          const isSelected = activeTabKey === key;

                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => onSelectThread(key)}
                              className={`ml-2 px-2.5 py-2 rounded-[7px] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? "bg-[#211b31] border border-[#44335e] text-[#f4f4f5]"
                                  : "hover:bg-[#18181b] text-[#c4c4cc] border border-transparent"
                              }`}
                            >
                              <div className="relative shrink-0">
                                {member.image ? (
                                  <img
                                    src={member.image}
                                    alt={member.name}
                                    className="size-6 rounded-full object-cover"
                                  />
                                ) : (
                                  <span className="size-6 rounded-full bg-[#29243c] text-[#ddd6fe] text-[9px] font-semibold flex items-center justify-center">
                                    {getInitials(member.name)}
                                  </span>
                                )}
                                <span
                                  title={member.isOnline ? "Online" : "Offline"}
                                  className={`absolute -bottom-0.5 -right-0.5 size-2 rounded-full ring-2 ring-[#111114] ${
                                    member.isOnline
                                      ? "bg-emerald-400"
                                      : "bg-zinc-600"
                                  }`}
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-medium truncate text-[#f4f4f5]">
                                  {member.name}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#18181b] border border-[#29292f] text-[#a1a1aa] capitalize">
                                    {member.roleLabel}
                                  </span>
                                  <span className="text-[9px] text-[#71717a]">
                                    {member.isOnline ? "Online" : "Offline"}
                                  </span>
                                </div>
                              </div>

                              {member.unreadCount > 0 && (
                                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#8b5cf6] text-white text-[9px] font-semibold flex items-center justify-center shrink-0">
                                  {member.unreadCount}
                                </span>
                              )}
                            </button>
                          );
                        })
                      ))}
                  </div>
                );
              })}
            </div>
          ))}

        {/* MENTOR MODE */}
        {workspaceMode === "mentor" &&
          (filteredMentorProjects.length === 0 ? (
            <div className="rounded-[8px] border border-[#29292f] bg-[#18181b]/60 p-4 text-center space-y-1">
              <p className="text-[11px] font-medium text-[#f4f4f5]">
                {mentorProjects.length === 0
                  ? "No active mentored projects"
                  : "No matching projects or assignees"}
              </p>
              <p className="text-[10px] text-[#71717a] leading-relaxed">
                {mentorProjects.length === 0
                  ? "Projects with at least one open task assigned to you as mentor appear here."
                  : "Try a different project, assignee, or task keyword."}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-[12px]">
              {filteredMentorProjects.map((project) => {
                const isExpanded = expandedProjectIds[project.id] ?? true;

                return (
                  <div key={project.id} className="flex flex-col gap-[4px]">
                    <button
                      type="button"
                      onClick={() => toggleProject(project.id)}
                      className="h-[34px] px-[8px] rounded-[6px] flex items-center gap-[8px] hover:bg-[#18181b] transition-colors text-left cursor-pointer"
                    >
                      <span className="text-[#a1a1aa] shrink-0">
                        {isExpanded ? (
                          <ChevronDown size={13} />
                        ) : (
                          <ChevronRight size={13} />
                        )}
                      </span>
                      <FolderGit2 size={13} className="text-[#c4b5fd] shrink-0" />
                      <span className="flex-1 min-w-0 truncate text-[11px] font-semibold text-[#f4f4f5]">
                        {project.name}
                      </span>
                      <span className="text-[10px] font-medium text-[#a1a1aa] shrink-0">
                        {project.assignees.length}
                      </span>
                    </button>

                    {isExpanded &&
                      (project.assignees.length === 0 ? (
                        <p className="pl-7 py-1 text-[10px] text-[#71717a]">
                          No task assignees in this project yet.
                        </p>
                      ) : (
                        project.assignees.map((assignee) => {
                          const key = `mentor:${project.id}:${assignee.id}`;
                          const isSelected = activeTabKey === key;

                          return (
                            <div key={key} className="flex flex-col gap-1">
                              <button
                                type="button"
                                onClick={() => onSelectThread(key)}
                                className={`ml-2 px-2.5 py-2 rounded-[7px] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                                  isSelected
                                    ? "bg-[#211b31] border border-[#44335e] text-[#f4f4f5]"
                                    : "hover:bg-[#18181b] text-[#c4c4cc] border border-transparent"
                                }`}
                              >
                                <div className="relative shrink-0">
                                  {assignee.image ? (
                                    <img
                                      src={assignee.image}
                                      alt={assignee.name}
                                      className="size-6 rounded-full object-cover"
                                    />
                                  ) : (
                                    <span className="size-6 rounded-full bg-[#29243c] text-[#ddd6fe] text-[9px] font-semibold flex items-center justify-center">
                                      {getInitials(assignee.name)}
                                    </span>
                                  )}
                                  <span
                                    title={assignee.isOnline ? "Online" : "Offline"}
                                    className={`absolute -bottom-0.5 -right-0.5 size-2 rounded-full ring-2 ring-[#111114] ${
                                      assignee.isOnline
                                        ? "bg-emerald-400"
                                        : "bg-zinc-600"
                                    }`}
                                  />
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="text-[11px] font-medium truncate text-[#f4f4f5]">
                                    {assignee.name}
                                  </div>
                                  <div className="text-[9px] text-[#a1a1aa] truncate mt-0.5">
                                    {assignee.roleLabel} ·{" "}
                                    {assignee.assignedTasks?.length ?? 0} task
                                    {(assignee.assignedTasks?.length ?? 0) === 1
                                      ? ""
                                      : "s"}
                                  </div>
                                </div>

                                {assignee.unreadCount > 0 && (
                                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#8b5cf6] text-white text-[9px] font-semibold flex items-center justify-center shrink-0">
                                    {assignee.unreadCount}
                                  </span>
                                )}
                              </button>

                              {/* Contextual task pills for this assignee */}
                              {isSelected &&
                                assignee.assignedTasks &&
                                assignee.assignedTasks.length > 0 && (
                                  <div className="ml-6 flex flex-col gap-1 py-0.5">
                                    {assignee.assignedTasks.map((task) => {
                                      const isTaskSelected =
                                        selectedContext?.taskId === task.id &&
                                        selectedContext?.assigneeId === assignee.id;
                                      return (
                                        <button
                                          key={task.id}
                                          type="button"
                                          onClick={() =>
                                            onSelectTask({
                                              projectId: project.id,
                                              projectName: project.name,
                                              taskId: task.id,
                                              taskTitle: task.title,
                                              mentorId: currentUserId,
                                              assigneeId: assignee.id,
                                            })
                                          }
                                          className={`px-2 py-1 rounded-[5px] flex items-center gap-1.5 text-left text-[10px] cursor-pointer ${
                                            isTaskSelected
                                              ? "bg-[#29213a] text-[#ddd6fe]"
                                              : "text-[#a1a1aa] hover:bg-[#18181b]"
                                          }`}
                                        >
                                          <span className="text-[8px]">
                                            {isTaskSelected ? "●" : "○"}
                                          </span>
                                          <span className="truncate flex-1">
                                            {task.title}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                            </div>
                          );
                        })
                      ))}
                  </div>
                );
              })}
            </div>
          ))}

        {/* DIRECT / INCOMING PARTICIPANT MODE */}
        {workspaceMode === "direct" &&
          (filteredDirect.length === 0 ? (
            <div className="rounded-[8px] border border-[#29292f] bg-[#18181b]/60 p-4 text-center space-y-1">
              <p className="text-[11px] font-medium text-[#f4f4f5]">
                No direct project threads
              </p>
              <p className="text-[10px] text-[#71717a] leading-relaxed">
                Conversations started by project owners or project mentors appear here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {filteredDirect.map((item) => {
                const key = `direct:${item.conversation?.id ?? `${item.projectId ?? "global"}:${item.id}`}`;
                const isSelected = activeTabKey === key;

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectThread(key)}
                    className={`px-2.5 py-2 rounded-[7px] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#211b31] border border-[#44335e] text-[#f4f4f5]"
                        : "hover:bg-[#18181b] text-[#c4c4cc] border border-transparent"
                    }`}
                  >
                    <div className="relative shrink-0">
                      <span className="size-6 rounded-full bg-[#29243c] text-[#ddd6fe] text-[9px] font-semibold flex items-center justify-center">
                        {getInitials(item.name)}
                      </span>
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 size-2 rounded-full ring-2 ring-[#111114] ${
                          item.isOnline ? "bg-emerald-400" : "bg-zinc-600"
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium truncate text-[#f4f4f5]">
                        {item.name}
                      </div>
                      <div className="text-[9px] text-[#a1a1aa] truncate">
                        {item.roleLabel}
                        {item.projectName ? ` · ${item.projectName}` : ""}
                      </div>
                    </div>
                    {item.unreadCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#8b5cf6] text-white text-[9px] font-semibold flex items-center justify-center">
                        {item.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}

        {/* MENTEE MODE (PRESERVED EXACTLY) */}
        {workspaceMode === "mentee" &&
          (filteredMenteeProjects.length === 0 ? (
            <div className="rounded-[8px] border border-[#29292f] bg-[#18181b]/60 p-4 text-center space-y-1">
              <p className="text-[11px] font-medium text-[#f4f4f5]">
                {projects.length === 0
                  ? "No open assigned tasks"
                  : "No matching projects or tasks"}
              </p>
              <p className="text-[10px] text-[#71717a] leading-relaxed">
                {projects.length === 0
                  ? "Tasks assigned to you with an active mentor appear here."
                  : "Try a different project or task keyword."}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-[12px]">
              {filteredMenteeProjects.map((project) => {
                const isExpanded = expandedProjectIds[project.id] ?? true;

                return (
                  <div key={project.id} className="flex flex-col gap-[2px]">
                    <button
                      type="button"
                      onClick={() => toggleProject(project.id)}
                      className="h-[34px] px-[8px] rounded-[6px] flex items-center gap-[8px] hover:bg-[#18181b] transition-colors text-left cursor-pointer"
                    >
                      <span className="text-[#a1a1aa] shrink-0">
                        {isExpanded ? (
                          <ChevronDown size={13} />
                        ) : (
                          <ChevronRight size={13} />
                        )}
                      </span>
                      <FolderGit2 size={13} className="text-[#c4b5fd] shrink-0" />
                      <span className="flex-1 min-w-0 truncate text-[11px] font-semibold text-[#f4f4f5]">
                        {project.name}
                      </span>
                      <span className="text-[10px] font-medium text-[#a1a1aa] shrink-0">
                        {project.tasks.length}
                      </span>
                    </button>

                    {isExpanded &&
                      project.tasks.map((task) => {
                        if (!task.mentor) return null;
                        const mentor = task.mentor;
                        const isSelected =
                          selectedContext?.taskId === task.id &&
                          selectedContext?.projectId === project.id;

                        return (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() =>
                              onSelectTask({
                                projectId: project.id,
                                projectName: project.name,
                                taskId: task.id,
                                taskTitle: task.title,
                                mentorId: mentor.id,
                              })
                            }
                            title={`Chat about "${task.title}" with ${mentor.name}`}
                            className={`min-h-[30px] ml-2 pl-[20px] pr-[8px] py-[6px] rounded-[6px] flex items-center gap-[9px] text-left transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-[#211b31] text-[#f4f4f5]"
                                : "hover:bg-[#18181b] text-[#c4c4cc]"
                            }`}
                          >
                            <span
                              className={`text-[9px] shrink-0 ${
                                isSelected ? "text-[#c4b5fd]" : "text-[#71717a]"
                              }`}
                            >
                              {isSelected ? "●" : "○"}
                            </span>
                            <span
                              className={`flex-1 min-w-0 truncate text-[11px] ${
                                isSelected
                                  ? "font-medium text-[#f4f4f5]"
                                  : "font-normal text-[#c4c4cc]"
                              }`}
                            >
                              {task.title}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                );
              })}
            </div>
          ))}
      </div>
    </aside>
  );
};
