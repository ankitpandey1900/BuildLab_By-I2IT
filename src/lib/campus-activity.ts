import { prisma } from "@/lib/prisma";
import { mapProjectRecord } from "@/lib/project-mapper";
import {
  buildCampusActivityMetrics,
  createEmptyCampusActivitySnapshot,
  type CampusActivitySnapshot,
  type CampusContributionEvent,
  type CampusHeatmapCell,
} from "@/lib/campus-activity-metrics";

export type {
  CampusActivitySnapshot,
  CampusContributionEvent,
  CampusHeatmapCell,
};

const SNAPSHOT_TTL_MS = 8_000;

const globalForActivity = globalThis as unknown as {
  __buildlabCampusSnapshot?: { data: CampusActivitySnapshot; expiresAt: number };
};

/**
 * Fetches live public/college campus repositories, recent contributions,
 * and a 14-week × 4-bucket activity matrix using non-sensitive public fields only.
 */
export async function getCampusActivitySnapshot(options: {
  bypassCache?: boolean;
} = {}): Promise<CampusActivitySnapshot> {
  const nowMs = Date.now();
  const cached = globalForActivity.__buildlabCampusSnapshot;
  if (!options.bypassCache && cached && cached.expiresAt > nowMs) {
    return cached.data;
  }

  try {
    const db = prisma as any;
    const now = new Date();
    const ninetyEightDaysAgo = new Date(now.getTime() - 98 * 24 * 60 * 60 * 1000);

    const publicProjectWhere = {
      archivedAt: null,
      status: { not: "archived" },
      visibility: { in: ["college", "public"] },
    };

    const [rawProjects, rawContributions, verifiedCount, totalEventsCount] =
      await Promise.all([
        db.project.findMany({
          where: publicProjectWhere,
          include: {
            owner: {
              select: {
                id: true,
                name: true,
                image: true,
                branchYear: true,
                emailVerified: true,
              },
            },
            members: {
              include: {
                user: { select: { id: true, name: true, image: true } },
              },
            },
            tasks: {
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                title: true,
                description: true,
                difficulty: true,
                status: true,
                role: true,
                suggestedFiles: true,
                assigneeId: true,
                assignee: { select: { id: true, name: true, image: true } },
                mentorId: true,
                mentor: { select: { id: true, name: true, image: true } },
              },
            },
            _count: {
              select: {
                members: true,
                verifiedContributions: true,
              },
            },
          },
          orderBy: { updatedAt: "desc" },
          take: 12,
        }),
        db.verifiedContribution.findMany({
          where: {
            OR: [{ project: publicProjectWhere }, { projectId: null }],
            createdAt: { gte: ninetyEightDaysAgo },
          },
          orderBy: { createdAt: "desc" },
          take: 250,
          select: {
            id: true,
            projectId: true,
            type: true,
            title: true,
            repo: true,
            verifiedByGitHub: true,
            source: true,
            sha: true,
            details: true,
            externalUrl: true,
            createdAt: true,
            user: { select: { name: true } },
            project: { select: { name: true, slug: true } },
          },
        }),
        db.verifiedContribution.count({
          where: {
            verifiedByGitHub: true,
            OR: [{ project: publicProjectWhere }, { projectId: null }],
          },
        }),
        db.verifiedContribution.count({
          where: {
            OR: [{ project: publicProjectWhere }, { projectId: null }],
          },
        }),
      ]);

    const projects = (rawProjects as any[]).map((project) =>
      mapProjectRecord(project, { isoLastActivity: true, safeOwnerHandle: true })
    );

    const snapshot = buildCampusActivityMetrics({
      projects,
      rawContributions: rawContributions as any[],
      verifiedCount,
      totalEventsCount,
      now,
    });

    globalForActivity.__buildlabCampusSnapshot = {
      data: snapshot,
      expiresAt: Date.now() + SNAPSHOT_TTL_MS,
    };

    return snapshot;
  } catch (error) {
    console.error("Failed to fetch campus activity snapshot:", error);
    return cached?.data ?? createEmptyCampusActivitySnapshot();
  }
}
