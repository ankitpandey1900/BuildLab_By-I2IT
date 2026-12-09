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
import type { ChatSidebarProjectDTO } from "@/lib/services/chat-types";
import type { SelectedTaskContext } from "@/hooks/useMenteeChat";

interface ChatSidebarProps {
  projects: ChatSidebarProjectDTO[];
  selectedContext: SelectedTaskContext | null;
  onSelectTask: (task: SelectedTaskContext | null) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  projects,
  selectedContext,
  onSelectTask,
  collapsed,
  onToggleCollapse,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedProjectIds, setExpandedProjectIds] = useState<
    Record<string, boolean>
  >({});

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects
      .map((project) => {
        const projectMatch = project.name.toLowerCase().includes(q);
        const matchingTasks = projectMatch
          ? project.tasks
          : project.tasks.filter(
              (t) =>
                t.title.toLowerCase().includes(q) ||
                t.mentor.name.toLowerCase().includes(q)
            );
        if (!projectMatch && matchingTasks.length === 0) return null;
        return { ...project, tasks: matchingTasks };
      })
      .filter((p): p is ChatSidebarProjectDTO => p !== null);
  }, [projects, searchQuery]);

  const toggleProject = (projectId: string) => {
    setExpandedProjectIds((prev) => ({
      ...prev,
      [projectId]: !(prev[projectId] ?? true),
    }));
  };

  if (collapsed) {
    return (
      <aside className="w-12 shrink-0 bg-[#111114] border-r border-[#29292f] flex flex-col items-center py-4 gap-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand projects & tasks sidebar"
          aria-label="Expand sidebar"
          className="size-[30px] rounded-[7px] bg-[#24212e] border border-[#514166] flex items-center justify-center text-[#c4b5fd] hover:opacity-90 cursor-pointer"
        >
          <PanelLeftOpen size={15} />
        </button>
      </aside>
    );
  }

  return (
    <aside className="w-full lg:w-[360px] shrink-0 bg-[#111114] border-b lg:border-b-0 lg:border-r border-[#29292f] flex flex-col max-h-[320px] lg:max-h-none overflow-hidden">
      {/* Task sidebar header (Figma 49:40) */}
      <div className="h-[66px] px-[18px] bg-[#111114] border-b border-[#29292f] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[#f4f4f5] leading-tight">
            Projects &amp; tasks
          </h2>
          <p className="text-[10px] text-[#a1a1aa] mt-[3px] truncate">
            Switch context without leaving chat
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse projects & tasks sidebar"
          aria-label="Collapse sidebar"
          className="size-[30px] shrink-0 rounded-[7px] bg-[#24212e] border border-[#514166] flex items-center justify-center text-[#c4b5fd] hover:opacity-90 cursor-pointer"
        >
          <PanelLeftClose size={15} />
        </button>
      </div>

      {/* Task list & search (Figma 49:50) */}
      <div className="p-[18px] flex-1 overflow-y-auto flex flex-col gap-[10px]">
        <label className="relative flex items-center gap-[8px] h-[36px] px-[10px] rounded-[8px] bg-[#18181b] border border-[#29292f] focus-within:border-[#514166] shrink-0">
          <Search size={14} className="text-[#a1a1aa] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects and tasks..."
            className="w-full bg-transparent text-[11px] text-[#f4f4f5] placeholder:text-[#a1a1aa] outline-none"
          />
        </label>

        <div className="flex items-center justify-between pt-1">
          <span className="text-[10px] font-semibold tracking-wide text-[#71717a] uppercase">
            YOUR WORKSPACES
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

        {filteredProjects.length === 0 ? (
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
            {filteredProjects.map((project) => {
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
                    <FolderGit2
                      size={13}
                      className="text-[#c4b5fd] shrink-0"
                    />
                    <span className="flex-1 min-w-0 truncate text-[11px] font-semibold text-[#f4f4f5]">
                      {project.name}
                    </span>
                    <span className="text-[10px] font-medium text-[#a1a1aa] shrink-0">
                      {project.tasks.length}
                    </span>
                  </button>

                  {isExpanded &&
                    project.tasks.map((task) => {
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
                              mentorId: task.mentor.id,
                            })
                          }
                          title={`Chat about "${task.title}" with ${task.mentor.name}`}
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
        )}
      </div>
    </aside>
  );
};
