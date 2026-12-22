"use client";

import React, { useEffect, useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  ListChecks,
  RefreshCw,
} from "lucide-react";
import { Avatar } from "@astryxdesign/core/Avatar";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import type { BuildLabThemeVariant } from "@/hooks/useDocumentThemeMode";
import type {
  CampusContributionEvent,
  CampusHeatmapCell,
} from "@/lib/campus-activity";
import type { Project } from "@/types";

interface CampusShipBoardProps {
  variant: BuildLabThemeVariant;
  activeTab: "cli" | "receipt";
  onSelectCallout: (tab: "cli" | "receipt") => void;
  projects: Project[];
  selectedRepoIndex: number;
  onSelectRepoIndex: (nextIndex: number) => void;
  heatmapWeeks: CampusHeatmapCell[][];
  recentEvents: CampusContributionEvent[];
  verifiedCount: number;
  totalEventsCount: number;
  isSyncing?: boolean;
  syncedAt?: string;
  onRefresh?: () => void;
}

type BoardSubTab = "graph" | "commits" | "tasks";
type GraphNodeId = "upper" | "feature" | "merge" | "head";

const EASE_OUT_CUBIC = [0.22, 1, 0.36, 1] as const;

function cleanTextClip(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

export function deriveBranchSlug(project?: Project | null): string {
  const firstTask = project?.tasks?.[0];
  if (firstTask?.title) {
    const words = firstTask.title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .join("-");
    if (words) return `fix/${words}`;
  }
  if (project?.slug) {
    const parts = project.slug.split("-").slice(0, 2).join("-");
    return `feat/${parts}`;
  }
  return "fix/csrf-header";
}

function formatDeterministicAge(iso?: string, referenceIso?: string): string {
  if (!iso || !referenceIso) return "recent";
  const diffMs = new Date(referenceIso).getTime() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return "just now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function buildSparklinePaths(values: number[], width: number, height: number): {
  line: string;
  area: string;
} {
  const pts = values.length > 1 ? values : [24, 38, 32, 48, 42, 60, 56, 74, 68, 86];
  const minVal = Math.min(...pts);
  const maxVal = Math.max(...pts, minVal + 1);
  const padX = 2;
  const padY = 5;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const coords = pts.map((val, i) => ({
    x: padX + (i / (pts.length - 1)) * usableW,
    y: padY + usableH - ((val - minVal) / (maxVal - minVal)) * usableH,
  }));

  let line = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const midX = ((prev.x + curr.x) / 2).toFixed(1);
    line += ` C ${midX} ${prev.y.toFixed(1)}, ${midX} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }

  const last = coords[coords.length - 1];
  const first = coords[0];
  const area = `${line} L ${last.x.toFixed(1)} ${height} L ${first.x.toFixed(1)} ${height} Z`;
  return { line, area };
}

/**
 * Interactive repository control deck:
 * Dedicated non-overlapping Graph zone with solid anchored commit popover + caret,
 * full-width recent commits feed without crowding, and Repository Health sparkline strip.
 */
export const CampusShipBoard: React.FC<CampusShipBoardProps> = ({
  variant,
  activeTab,
  onSelectCallout,
  projects,
  selectedRepoIndex,
  onSelectRepoIndex,
  heatmapWeeks,
  recentEvents,
  totalEventsCount,
  isSyncing = false,
  syncedAt,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<BoardSubTab>("graph");
  const [selectedNode, setSelectedNode] = useState<GraphNodeId>("merge");
  const [copiedSha, setCopiedSha] = useState<string | null>(null);
  const [hasMounted, setHasMounted] = useState(false);
  const sparkId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const canAnimate = hasMounted && !prefersReducedMotion;
  const isLight = variant === "light";
  const isEyeProtect = variant === "eye-protect";

  const accentStroke = isLight ? "#9a4620" : isEyeProtect ? "#c49552" : "#c97e54";
  const secondaryStroke = isLight ? "#64748b" : isEyeProtect ? "#9d8e7d" : "#78859b";
  const semanticPass = isLight ? "#15803d" : "#34d399";
  const railStroke = isLight ? "#d6d0c4" : isEyeProtect ? "#3e3223" : "#292f3d";
  const nodeBg = isLight ? "#ffffff" : isEyeProtect ? "#1c1813" : "#12151d";

  const safeIndex =
    projects.length > 0 ? Math.min(selectedRepoIndex, projects.length - 1) : 0;
  const activeProject = projects[safeIndex] ?? null;
  const repoKey = activeProject?.id || `repo-${safeIndex}`;

  const projectEvents = recentEvents.filter(
    (ev) =>
      activeProject &&
      (ev.projectId === activeProject.id ||
        ev.repo.toLowerCase().includes(activeProject.slug.toLowerCase()))
  );
  const feedEvents = (projectEvents.length > 0 ? projectEvents : recentEvents).slice(0, 5);
  const primaryEvent = feedEvents[0] ?? null;
  const secondaryEvent = feedEvents[1] ?? primaryEvent;

  const branchLabel = deriveBranchSlug(activeProject);
  const upperBranchLabel = activeProject?.tasks?.[1]?.title
    ? `feat/${activeProject.tasks[1].title.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim().split(/\s+/)[0] || "tasks"}`
    : "feat/telemetry";

  const primaryTask = activeProject?.tasks?.[0];
  const tasksList = activeProject?.tasks ?? [];
  const openRolesList = activeProject?.openRoles ?? [];

  const weeklyBarValues = heatmapWeeks
    .slice(-10)
    .map((week) => week.reduce((acc, c) => acc + c.count, 0));
  const sparkline = buildSparklinePaths(weeklyBarValues, 136, 36);

  const contributorList = (() => {
    const seen = new Set<string>();
    const list: { id: string; name: string; avatarUrl?: string }[] = [];
    if (activeProject?.owner) {
      seen.add(activeProject.owner.id);
      list.push({
        id: activeProject.owner.id,
        name: activeProject.owner.name,
        avatarUrl: activeProject.owner.avatarUrl,
      });
    }
    for (const member of activeProject?.members ?? []) {
      const mId = member.user?.id || member.userId;
      if (!seen.has(mId)) {
        seen.add(mId);
        list.push({
          id: mId,
          name: member.user?.name || "Contributor",
          avatarUrl: member.user?.avatarUrl,
        });
      }
    }
    return list;
  })();

  const handleCopySha = (shaText: string) => {
    navigator.clipboard?.writeText(shaText);
    setCopiedSha(shaText);
    window.setTimeout(() => setCopiedSha(null), 1600);
  };

  const handleNodeSelect = (nodeId: GraphNodeId, targetTab: "cli" | "receipt") => {
    setSelectedNode(nodeId);
    onSelectCallout(targetTab);
  };

  const handleCycleRepo = (delta: number) => {
    if (projects.length <= 1) return;
    const next = (safeIndex + delta + projects.length) % projects.length;
    setSelectedNode("merge");
    onSelectRepoIndex(next);
  };

  const nodePopoverData: Record<
    GraphNodeId,
    {
      title: string;
      subtitle: string;
      authorName: string;
      authorAvatar?: string;
      age: string;
      sha: string;
      workbenchTab: "cli" | "receipt";
    }
  > = {
    merge: {
      title: primaryEvent?.title || `Verified receipt on ${activeProject?.name || "repo"}`,
      subtitle:
        primaryEvent?.details ||
        `${activeProject?.collaboratorsCount ?? 1} contributor${(activeProject?.collaboratorsCount ?? 1) === 1 ? "" : "s"} · campus gated`,
      authorName: primaryEvent?.contributorName || activeProject?.owner.name || "Aarav Sharma",
      authorAvatar: activeProject?.owner.avatarUrl,
      age: formatDeterministicAge(primaryEvent?.createdAt, syncedAt),
      sha: (primaryEvent?.sha || activeProject?.id || "a7f3e9c").slice(0, 7),
      workbenchTab: "receipt",
    },
    feature: {
      title: primaryTask?.title || `Branch ${branchLabel}`,
      subtitle: `${primaryTask?.difficulty ?? "beginner"} task · ${openRolesList.length} role${openRolesList.length === 1 ? "" : "s"} open`,
      authorName: primaryTask?.assignee?.name || activeProject?.owner.name || "Aarav Sharma",
      authorAvatar: primaryTask?.assignee?.avatarUrl || activeProject?.owner.avatarUrl,
      age: (primaryTask?.status ?? "open").replace("_", " "),
      sha: (activeProject?.id || "4f8a10c").slice(0, 7),
      workbenchTab: "cli",
    },
    head: {
      title: `Mainline head · ${activeProject?.slug || "campus-repo"}`,
      subtitle: primaryEvent?.verifiedByGitHub
        ? "Verified via GitHub webhook"
        : "Synced from campus ledger",
      authorName: activeProject?.owner.name || "Maintainer",
      authorAvatar: activeProject?.owner.avatarUrl,
      age: formatDeterministicAge(activeProject?.lastActivity, syncedAt),
      sha: (primaryEvent?.sha || activeProject?.id || "99b2c3d").slice(0, 7),
      workbenchTab: "receipt",
    },
    upper: {
      title: secondaryEvent?.title || activeProject?.tasks?.[1]?.title || upperBranchLabel,
      subtitle: secondaryEvent?.repo || activeProject?.owner.branchOrMajor || "I2IT Engineering",
      authorName: secondaryEvent?.contributorName || activeProject?.owner.name || "Contributor",
      authorAvatar: activeProject?.owner.avatarUrl,
      age: formatDeterministicAge(secondaryEvent?.createdAt, syncedAt),
      sha: (secondaryEvent?.sha || "c3e9a72").slice(0, 7),
      workbenchTab: "cli",
    },
  };

  const activePopover = nodePopoverData[selectedNode];

  const subTabs: {
    id: BoardSubTab;
    label: string;
    count?: number;
    Icon: React.ComponentType<{ size?: number; className?: string }>;
  }[] = [
    { id: "graph", label: "Graph", Icon: GitBranch },
    { id: "commits", label: "Commits", count: feedEvents.length, Icon: GitCommitHorizontal },
    {
      id: "tasks",
      label: tasksList.length > 0 ? "Tasks" : "Roles",
      count: tasksList.length > 0 ? tasksList.length : openRolesList.length,
      Icon: ListChecks,
    },
  ];

  const activeGraphCoords = {
    upper: { cx: 166, cy: 112, color: secondaryStroke },
    feature: { cx: 195, cy: 190, color: accentStroke },
    merge: { cx: 304, cy: 154, color: semanticPass },
    head: { cx: 382, cy: 154, color: accentStroke },
  }[selectedNode];

  const popoverLeftAligned = selectedNode === "upper" || selectedNode === "feature";
  const popoverPositionClass = popoverLeftAligned
    ? "sm:left-4 sm:right-auto"
    : "sm:right-4 sm:left-auto";

  // Bottom caret aligns above the selected commit node inside the left/right-docked popover
  const caretLeftClass =
    selectedNode === "upper"
      ? "sm:left-[144px]"
      : selectedNode === "feature"
      ? "sm:left-[174px]"
      : selectedNode === "merge"
      ? "sm:left-[62px]"
      : "sm:left-[142px]";

  return (
    <div className="relative w-full max-w-[580px] lg:max-w-none mx-auto select-none">
      <div className="relative overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[0_14px_38px_rgba(15,23,42,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_22px_54px_rgba(0,0,0,0.52)]">
        {/* Top Chrome: Full Repo Slug + Pager + Sync */}
        <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2 bg-[var(--bg-surface-elevated)]/35">
          <div className="flex items-center gap-2 min-w-0">
            <StatusDot
              variant={isEyeProtect ? "warning" : "success"}
              label="Live campus stream"
            />
            <span className="font-mono text-[12px] font-medium text-[var(--text-pure)] truncate">
              {`i2it / ${activeProject?.slug || "gate-prep-tracker"}`}
            </span>
            <span className="hidden md:inline-flex shrink-0 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-tertiary)] capitalize">
              {activeProject?.visibility || "college"}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {projects.length > 1 && (
              <div className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <button
                  type="button"
                  onClick={() => handleCycleRepo(-1)}
                  aria-label="Previous live repository"
                  title="Previous repository"
                  className="inline-flex min-h-8 min-w-8 sm:h-6 sm:w-6 sm:min-h-0 sm:min-w-0 items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-pure)] active:scale-95 cursor-pointer transition-[color,transform]"
                >
                  <ChevronLeft size={13} strokeWidth={1.75} />
                </button>
                <span className="px-1.5 font-mono text-[10px] text-[var(--text-tertiary)] tabular-nums border-x border-[var(--border-subtle)]">
                  {safeIndex + 1}/{projects.length}
                </span>
                <button
                  type="button"
                  onClick={() => handleCycleRepo(1)}
                  aria-label="Next live repository"
                  title="Next repository"
                  className="inline-flex min-h-8 min-w-8 sm:h-6 sm:w-6 sm:min-h-0 sm:min-w-0 items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-pure)] active:scale-95 cursor-pointer transition-[color,transform]"
                >
                  <ChevronRight size={13} strokeWidth={1.75} />
                </button>
              </div>
            )}

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isSyncing}
                aria-label="Sync live campus activity"
                title="Refresh live database snapshot"
                className="inline-flex min-h-8 min-w-8 sm:h-6 sm:w-6 sm:min-h-0 sm:min-w-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-tertiary)] hover:text-[var(--text-pure)] hover:border-[var(--border-hover)] active:scale-95 transition-[color,border-color,transform] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  size={12}
                  strokeWidth={1.75}
                  className={isSyncing ? "animate-spin" : ""}
                />
              </button>
            )}
          </div>
        </div>

        {/* Underline Sub-Tab Strip */}
        <div
          role="tablist"
          aria-label="Repository telemetry view"
          className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 bg-[var(--bg-surface-elevated)]/35"
        >
          <div className="flex items-center gap-1">
            {subTabs.map(({ id, label, count, Icon }) => {
              const isSelected = subTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSubTab(id)}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 py-2 font-mono text-[11px] transition-colors cursor-pointer ${
                    isSelected
                      ? "text-[var(--text-pure)] font-medium"
                      : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
                  }`}
                >
                  <Icon
                    size={12}
                    className={isSelected ? "text-[var(--accent-primary)]" : "text-[var(--text-tertiary)]"}
                  />
                  <span>{label}</span>
                  {typeof count === "number" && (
                    <span className="rounded-full bg-[var(--bg-surface-elevated)] px-1.5 text-[9.5px] text-[var(--text-secondary)] tabular-nums">
                      {count}
                    </span>
                  )}
                  {isSelected && (
                    <motion.span
                      layoutId={hasMounted ? "shipboard-subtab-underline" : undefined}
                      transition={canAnimate ? { duration: 0.2, ease: EASE_OUT_CUBIC } : { duration: 0 }}
                      className="absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-[var(--accent-primary)]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onSelectCallout(activeTab === "cli" ? "receipt" : "cli")}
            className="hidden sm:inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-tertiary)] hover:text-[var(--text-pure)] transition-colors cursor-pointer"
          >
            <span>{activeTab === "cli" ? "Inspect receipt" : "Inspect CLI"}</span>
            <ArrowUpRight size={11} />
          </button>
        </div>

        {/* Interactive Deck Content */}
        <AnimatePresence mode="wait" initial={false}>
          {subTab === "graph" && (
            <motion.div
              key={`graph-${repoKey}`}
              initial={canAnimate ? { opacity: 0, y: 4 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={canAnimate ? { opacity: 0, y: -4 } : undefined}
              transition={{ duration: 0.18, ease: EASE_OUT_CUBIC }}
            >
              {/* Spacious Multi-Branch Graph Arena (zero overlaps, solid opaque popover) */}
              <div className="relative px-4 pt-3.5 pb-2 border-b border-[var(--border-subtle)] overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-40"
                  style={{
                    backgroundImage: `radial-gradient(${
                      isLight ? "rgba(22,21,19,0.06)" : "rgba(161,161,170,0.08)"
                    } 1px, transparent 1px)`,
                    backgroundSize: "18px 18px",
                  }}
                />

                {/* Solid Opaque Commit Popover docked cleanly in upper sky over active node */}
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${selectedNode}-${repoKey}`}
                    initial={canAnimate ? { opacity: 0, y: 4 } : false}
                    animate={{ opacity: 1, y: 0 }}
                    exit={canAnimate ? { opacity: 0, y: -3 } : undefined}
                    transition={{ duration: 0.16, ease: EASE_OUT_CUBIC }}
                    className={`relative z-20 mb-3 sm:mb-0 sm:absolute ${popoverPositionClass} sm:top-3 sm:w-[272px] rounded-xl border border-[var(--border-hover)] bg-[var(--bg-surface-elevated)] p-2.5 shadow-[0_12px_28px_rgba(0,0,0,0.22)] dark:shadow-[0_16px_36px_rgba(0,0,0,0.65)]`}
                  >
                    {/* Crisp bottom pointer caret toward graph node */}
                    <span
                      aria-hidden="true"
                      className={`hidden sm:block absolute -bottom-[5px] ${caretLeftClass} h-2.5 w-2.5 rotate-45 border-b border-r border-[var(--border-hover)] bg-[var(--bg-surface-elevated)]`}
                    />

                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-1.5 min-w-0">
                        <GitMerge size={12} className="text-[var(--accent-primary)] shrink-0 mt-0.5" />
                        <span className="font-mono text-[11px] font-medium text-[var(--text-pure)] leading-snug line-clamp-1">
                          {activePopover.title}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectCallout(activePopover.workbenchTab)}
                        className="inline-flex items-center gap-0.5 font-mono text-[10px] text-[var(--accent-primary)] hover:underline shrink-0 cursor-pointer"
                      >
                        <span>Open</span>
                        <ArrowUpRight size={10} />
                      </button>
                    </div>

                    <p className="mt-0.5 font-mono text-[10px] text-[var(--text-tertiary)] truncate">
                      {activePopover.subtitle}
                    </p>

                    <div className="mt-2 pt-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Avatar
                          name={activePopover.authorName}
                          src={activePopover.authorAvatar}
                          size={16}
                          tooltip={false}
                        />
                        <span className="font-mono text-[10px] text-[var(--text-secondary)] truncate">
                          {`${activePopover.authorName.split(" ")[0]} · ${activePopover.age}`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopySha(activePopover.sha)}
                        aria-label={`Copy commit ${activePopover.sha}`}
                        className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-pure)] transition-colors cursor-pointer shrink-0"
                      >
                        <span>{activePopover.sha}</span>
                        {copiedSha === activePopover.sha ? (
                          <Check size={10} className="text-emerald-500" />
                        ) : (
                          <Copy size={10} />
                        )}
                      </button>
                    </div>
                  </motion.div>
                </AnimatePresence>

                {/* Non-overlapping Multi-Branch Topology (y=0..100 dedicated popover sky) */}
                <div className="relative z-10">
                  <svg
                    viewBox="0 0 520 226"
                    role="img"
                    aria-label="Interactive repository multi-branch commit graph"
                    className="w-full h-auto block overflow-visible"
                  >
                    {/* Faint centerline guide */}
                    <line x1="12" y1="154" x2="508" y2="154" stroke={railStroke} strokeWidth="1" strokeDasharray="3 4" opacity="0.45" />

                    {/* Dashed vertical SVG tether from floating commit card to active node */}
                    <line
                      x1={activeGraphCoords.cx}
                      y1="88"
                      x2={activeGraphCoords.cx}
                      y2={activeGraphCoords.cy - 9}
                      stroke={activeGraphCoords.color}
                      strokeWidth="1.35"
                      strokeDasharray="3 3"
                      strokeOpacity="0.65"
                      className="hidden sm:block"
                    />

                    {/* Upper branch rail safely below upper sky [y=112] */}
                    <motion.path
                      key={`upper-rail-${repoKey}`}
                      d="M 72 154 C 94 154, 100 112, 124 112 L 210 112 C 234 112, 240 154, 262 154"
                      fill="none"
                      stroke={secondaryStroke}
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      initial={canAnimate ? { pathLength: 0.2, opacity: 0.4 } : false}
                      animate={{ pathLength: 1, opacity: selectedNode === "upper" ? 1 : 0.7 }}
                      transition={{ duration: 0.45, ease: EASE_OUT_CUBIC }}
                    />

                    {/* Main trunk */}
                    <path
                      d="M 58 154 L 304 154"
                      fill="none"
                      stroke={railStroke}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <motion.path
                      key={`head-rail-${repoKey}`}
                      d="M 304 154 L 426 154"
                      fill="none"
                      stroke={selectedNode === "head" ? semanticPass : accentStroke}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      initial={canAnimate ? { pathLength: 0.15, opacity: 0.4 } : false}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.45, delay: 0.1, ease: EASE_OUT_CUBIC }}
                    />

                    {/* Lower active branch in Matte Terracotta merging at (304, 154) */}
                    <motion.path
                      key={`lower-rail-${repoKey}`}
                      d="M 72 154 C 102 154, 112 190, 144 190 L 244 190 C 274 190, 282 154, 304 154"
                      fill="none"
                      stroke={accentStroke}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      initial={canAnimate ? { pathLength: 0.1, opacity: 0.4 } : false}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.5, ease: EASE_OUT_CUBIC }}
                    />

                    {/* Desktop/Tablet SVG branch pills (hidden on cramped <640px mobile screens) */}
                    <g className="hidden sm:block">
                      {/* "main" pill on left */}
                      <rect x="8" y="143" width="48" height="22" rx="6" fill={nodeBg} stroke={railStroke} strokeWidth="1.2" />
                      <text x="32" y="154.5" textAnchor="middle" dominantBaseline="middle" fill={secondaryStroke} fontSize="10" fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace">
                        main
                      </text>

                      {/* Upper branch pill neatly framed inside upper lane gap [y=125..144] */}
                      <rect x="112" y="125" width="108" height="19" rx="6" fill={nodeBg} stroke={railStroke} strokeWidth="1.1" />
                      <text x="166" y="135" textAnchor="middle" dominantBaseline="middle" fill={secondaryStroke} fontSize="9.5" fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace">
                        {cleanTextClip(upperBranchLabel, 16)}
                      </text>

                      {/* Lower active terracotta branch pill below curve [y=202..221] */}
                      <rect x="132" y="202" width="126" height="19" rx="6" fill={nodeBg} stroke={accentStroke} strokeOpacity="0.45" strokeWidth="1" />
                      <text x="195" y="212" textAnchor="middle" dominantBaseline="middle" fill={accentStroke} fontSize="9.5" fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace">
                        {cleanTextClip(branchLabel, 18)}
                      </text>

                      {/* Right release SHA pill */}
                      <rect x="428" y="143" width="82" height="22" rx="6" fill={nodeBg} stroke={semanticPass} strokeOpacity="0.45" strokeWidth="1.1" />
                      <text x="469" y="154.5" textAnchor="middle" dominantBaseline="middle" fill={semanticPass} fontSize="10" fontWeight="600" fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace">
                        {(primaryEvent?.sha || activeProject?.createdAt.slice(2, 10) || "9f821cb").slice(0, 7)}
                      </text>
                    </g>

                    {/* Origin node */}
                    <circle cx="72" cy="154" r="4.8" fill={nodeBg} stroke={railStroke} strokeWidth="2.2" />

                    {/* Interactive Clickable Graph Nodes */}
                    {(
                      [
                        { id: "upper", cx: 166, cy: 112, color: secondaryStroke, tab: "cli" },
                        { id: "feature", cx: 195, cy: 190, color: accentStroke, tab: "cli" },
                        { id: "merge", cx: 304, cy: 154, color: semanticPass, tab: "receipt" },
                        { id: "head", cx: 382, cy: 154, color: accentStroke, tab: "receipt" },
                      ] as const
                    ).map((node) => {
                      const active = selectedNode === node.id;
                      return (
                        <g
                          key={node.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`Inspect ${node.id} commit node`}
                          onClick={() => handleNodeSelect(node.id, node.tab)}
                          onMouseEnter={() => setSelectedNode(node.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleNodeSelect(node.id, node.tab);
                            }
                          }}
                          className="cursor-pointer focus:outline-none"
                        >
                          <circle cx={node.cx} cy={node.cy} r="14" fill="transparent" />
                          <circle
                            cx={node.cx}
                            cy={node.cy}
                            r={active ? 10 : 7}
                            fill={node.color}
                            opacity={active ? 0.22 : 0}
                            className="transition-[r,opacity] duration-150"
                          />
                          <circle
                            cx={node.cx}
                            cy={node.cy}
                            r={active ? 6 : 4.8}
                            fill={active ? node.color : nodeBg}
                            stroke={node.color}
                            strokeWidth="2.1"
                            className="transition-[r,fill] duration-150"
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {/* Legible Mobile Branch Legend (>=11px text replacing scaled SVG labels on <640px) */}
                  <div className="sm:hidden mt-2 pb-1 flex flex-wrap items-center gap-1.5" role="group" aria-label="Branch node selector">
                    {(
                      [
                        { id: "upper", label: cleanTextClip(upperBranchLabel, 18), tab: "cli" },
                        { id: "feature", label: cleanTextClip(branchLabel, 18), tab: "cli" },
                        { id: "merge", label: "main · merge", tab: "receipt" },
                        {
                          id: "head",
                          label: `head ${(primaryEvent?.sha || activeProject?.createdAt.slice(2, 10) || "9f821cb").slice(0, 7)}`,
                          tab: "receipt",
                        },
                      ] as const
                    ).map((chip) => {
                      const active = selectedNode === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleNodeSelect(chip.id, chip.tab)}
                          className={`rounded-md border px-2 py-1 font-mono text-[11px] leading-none transition-colors cursor-pointer ${
                            active
                              ? "border-[var(--accent-primary)] bg-[var(--accent-muted)] text-[var(--text-pure)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Bottom Stacked Clean Layout: Full-Width Commits + Horizontal Repo Health Strip */}
              <div className="divide-y divide-[var(--border-subtle)]">
                {/* Full-Width Latest Commits (no cramped 250px "..." clipping!) */}
                <div className="px-4 py-2.5 space-y-1">
                  <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-tertiary)] pb-0.5">
                    <span>Latest ledger activity</span>
                    <button
                      type="button"
                      onClick={() => setSubTab("commits")}
                      className="text-[var(--accent-primary)] hover:underline cursor-pointer"
                    >
                      {`View all (${feedEvents.length})`}
                    </button>
                  </div>

                  {feedEvents.length === 0 ? (
                    <div className="py-1 font-mono text-[10.5px] text-[var(--text-tertiary)]">
                      Webhook listener ready — awaiting first commit push.
                    </div>
                  ) : (
                    feedEvents.slice(0, 2).map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          setSelectedNode("merge");
                          onSelectCallout("receipt");
                        }}
                        className="w-full flex items-center justify-between gap-3 rounded-lg px-2 py-1 text-left hover:bg-[var(--bg-surface-elevated)] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                              ev.verifiedByGitHub ? "bg-emerald-500" : "bg-[var(--accent-primary)]"
                            }`}
                          />
                          <span className="font-mono text-[11px] text-[var(--text-primary)] truncate">
                            {ev.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 font-mono text-[10px] text-[var(--text-tertiary)] tabular-nums">
                          <span className="hidden sm:inline">{formatDeterministicAge(ev.createdAt, syncedAt)}</span>
                          <span className="rounded bg-[var(--bg-surface-elevated)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                            {(ev.sha || ev.id).slice(0, 7)}
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                {/* Clean Horizontal Repo Health + Sparkline + Contributors Bar */}
                <div className="px-4 py-2.5 bg-[var(--bg-surface-elevated)]/25 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Activity size={12} className="text-[var(--accent-primary)]" />
                      <span className="font-mono text-[10.5px] font-medium text-[var(--text-pure)]">
                        Health
                      </span>
                    </div>

                    <svg
                      viewBox="0 0 136 36"
                      aria-label="10-week repository commit sparkline"
                      className="w-[104px] sm:w-[136px] h-7 block overflow-visible shrink-0"
                    >
                      <defs>
                        <linearGradient id={`spark-${sparkId}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={accentStroke} stopOpacity="0.22" />
                          <stop offset="100%" stopColor={accentStroke} stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <path d={sparkline.area} fill={`url(#spark-${sparkId})`} />
                      <path
                        d={sparkline.line}
                        fill="none"
                        stroke={accentStroke}
                        strokeWidth="1.75"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>

                  <div className="flex items-center gap-4 font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                    <span>
                      <strong className="text-[var(--text-pure)] font-medium">{totalEventsCount}</strong> commits
                    </span>
                    <span>
                      <strong className="text-[var(--text-pure)] font-medium">{openRolesList.length}</strong> roles
                    </span>
                    <div className="flex items-center -space-x-1.5 pl-1">
                      {contributorList.slice(0, 4).map((person) => (
                        <Avatar
                          key={person.id}
                          name={person.name}
                          src={person.avatarUrl}
                          size={20}
                          tooltip={false}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {subTab === "commits" && (
            <motion.div
              key={`commits-${repoKey}`}
              initial={canAnimate ? { opacity: 0, y: 4 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={canAnimate ? { opacity: 0, y: -4 } : undefined}
              transition={{ duration: 0.18, ease: EASE_OUT_CUBIC }}
              className="p-3.5 space-y-2"
            >
              {feedEvents.length === 0 ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/30 p-4 text-center font-mono text-[11px] text-[var(--text-secondary)]">
                  No commit receipts recorded yet. Connect a GitHub webhook or push a starter branch.
                </div>
              ) : (
                feedEvents.map((ev) => {
                  const short = (ev.sha || ev.id).slice(0, 7);
                  return (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={ev.contributorName} size={24} tooltip={false} />
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-medium text-[var(--text-pure)] truncate">
                            {ev.title}
                          </div>
                          <div className="font-mono text-[10px] text-[var(--text-tertiary)] truncate">
                            {`@${ev.contributorHandle} · ${formatDeterministicAge(ev.createdAt, syncedAt)}`}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopySha(short)}
                          className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 font-mono text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-pure)] cursor-pointer"
                        >
                          <span>{short}</span>
                          {copiedSha === short ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectCallout("receipt")}
                          className="font-mono text-[10px] text-[var(--accent-primary)] hover:underline cursor-pointer px-1"
                        >
                          JSON
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </motion.div>
          )}

          {subTab === "tasks" && (
            <motion.div
              key={`tasks-${repoKey}`}
              initial={canAnimate ? { opacity: 0, y: 4 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={canAnimate ? { opacity: 0, y: -4 } : undefined}
              transition={{ duration: 0.18, ease: EASE_OUT_CUBIC }}
              className="p-3.5 space-y-2"
            >
              {tasksList.length === 0 ? (
                openRolesList.length === 0 ? (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/30 p-4 text-center font-mono text-[11px] text-[var(--text-secondary)]">
                    Active campus collaboration repository. Open workspace to pitch a contribution.
                  </div>
                ) : (
                  openRolesList.map((role, rIdx) => (
                    <div
                      key={rIdx}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] font-medium text-[var(--text-pure)] truncate">
                          {role.role}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--text-tertiary)] truncate">
                          {role.description}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectCallout("cli")}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[10px] text-[var(--accent-primary)] hover:border-[var(--border-hover)] cursor-pointer shrink-0"
                      >
                        <span>CLI</span>
                        <ArrowUpRight size={10} />
                      </button>
                    </div>
                  ))
                )
              ) : (
                tasksList.slice(0, 4).map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-medium text-[var(--text-pure)] truncate">
                        {task.title}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--text-tertiary)] truncate capitalize">
                        {`${task.difficulty} · ${(task.status ?? "open").replace("_", " ")}${task.linkedRole ? ` · ${task.linkedRole}` : ""}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectCallout("cli")}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[10px] text-[var(--accent-primary)] hover:border-[var(--border-hover)] cursor-pointer shrink-0"
                    >
                      <span>CLI</span>
                      <ArrowUpRight size={10} />
                    </button>
                  </div>
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
