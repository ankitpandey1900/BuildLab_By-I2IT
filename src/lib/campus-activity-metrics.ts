import { toSafeHandle } from "@/lib/project-mapper";
import type { Project } from "@/types";

export interface CampusContributionEvent {
  id: string;
  projectId: string | null;
  projectName: string;
  projectSlug: string;
  type: string;
  title: string;
  repo: string;
  verifiedByGitHub: boolean;
  source: string;
  sha: string | null;
  details: string | null;
  externalUrl: string | null;
  contributorName: string;
  contributorHandle: string;
  createdAt: string;
}

export interface CampusHeatmapCell {
  weekIndex: number;
  bucketIndex: number;
  label: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface CampusActivitySnapshot {
  projects: Project[];
  heatmapWeeks: CampusHeatmapCell[][];
  weeklyBars: number[];
  recentEvents: CampusContributionEvent[];
  stats: {
    repoCount: number;
    taskCount: number;
    openRoleCount: number;
    contributorCount: number;
    verifiedCount: number;
    totalEventsCount: number;
  };
  syncedAt: string;
}

export function buildCampusActivityMetrics(params: {
  projects: Project[];
  rawContributions: any[];
  verifiedCount: number;
  totalEventsCount: number;
  now?: Date;
}): CampusActivitySnapshot {
  const { projects, rawContributions, verifiedCount, totalEventsCount } = params;
  const now = params.now ?? new Date();
  const counts: number[][] = Array.from({ length: 14 }, () => [0, 0, 0, 0]);
  const msPerDay = 24 * 60 * 60 * 1000;
  const startMs = now.getTime() - 98 * msPerDay;

  for (const row of rawContributions) {
    const createdMs = new Date(row.createdAt).getTime();
    const dayOffset = Math.floor((createdMs - startMs) / msPerDay);
    if (dayOffset < 0 || dayOffset >= 98) continue;
    const weekIndex = Math.min(13, Math.floor(dayOffset / 7));
    const dayInWeek = dayOffset % 7;
    const bucketIndex = Math.min(3, Math.floor((dayInWeek * 4) / 7));
    counts[weekIndex][bucketIndex] += 1;
  }

  const maxBucket = Math.max(1, ...counts.flat());
  const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

  const heatmapWeeks: CampusHeatmapCell[][] = counts.map((weekCounts, weekIndex) => {
    const weekStart = new Date(startMs + weekIndex * 7 * msPerDay);
    const weekLabel = dateFmt.format(weekStart);

    return weekCounts.map((count, bucketIndex) => {
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (count > 0) {
        const ratio = count / maxBucket;
        level = ratio >= 0.75 ? 4 : ratio >= 0.45 ? 3 : ratio >= 0.2 ? 2 : 1;
      }
      return {
        weekIndex,
        bucketIndex,
        label: `Week of ${weekLabel}`,
        count,
        level,
      };
    });
  });

  const weekTotals = counts.slice(-10).map((w) => w.reduce((sum, v) => sum + v, 0));
  const maxWeekTotal = Math.max(1, ...weekTotals);
  const weeklyBars = weekTotals.map((total) =>
    total === 0 ? 18 : Math.round(24 + (total / maxWeekTotal) * 70)
  );

  const recentEvents: CampusContributionEvent[] = rawContributions.slice(0, 24).map((row) => {
    const contributorName = row.user?.name || "Campus contributor";
    return {
      id: row.id,
      projectId: row.projectId ?? null,
      projectName: row.project?.name || row.repo,
      projectSlug: row.project?.slug || row.repo,
      type: row.type,
      title: row.title,
      repo: row.repo,
      verifiedByGitHub: Boolean(row.verifiedByGitHub),
      source: row.source,
      sha: row.sha ?? null,
      details: row.details ?? null,
      externalUrl: row.externalUrl ?? null,
      contributorName,
      contributorHandle: toSafeHandle(contributorName),
      createdAt: new Date(row.createdAt).toISOString(),
    };
  });

  return {
    projects,
    heatmapWeeks,
    weeklyBars,
    recentEvents,
    stats: {
      repoCount: projects.length,
      taskCount: projects.reduce((acc, p) => acc + (p.tasks?.length || 0), 0),
      openRoleCount: projects.reduce((acc, p) => acc + (p.openRoles?.length || 0), 0),
      contributorCount: projects.reduce(
        (acc, p) => acc + Math.max(1, p.collaboratorsCount || 1),
        0
      ),
      verifiedCount,
      totalEventsCount,
    },
    syncedAt: now.toISOString(),
  };
}

export function createEmptyCampusActivitySnapshot(now = new Date()): CampusActivitySnapshot {
  return buildCampusActivityMetrics({
    projects: [],
    rawContributions: [],
    verifiedCount: 0,
    totalEventsCount: 0,
    now,
  });
}
