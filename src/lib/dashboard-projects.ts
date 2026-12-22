import { prisma } from "@/lib/prisma";
import { mapProjectRecord } from "@/lib/project-mapper";
import type { Project } from "@/types";

export const DASHBOARD_PROJECT_BATCH_SIZE = 18;
export const DASHBOARD_PROJECT_PAGE_SIZE = 9;

export function mapDashboardProject(project: any): Project {
  return mapProjectRecord(project, { isoLastActivity: false, safeOwnerHandle: false });
}

const dashboardProjectInclude = {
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
    include: { user: { select: { id: true, name: true, image: true } } },
  },
  tasks: {
    orderBy: { createdAt: "desc" as const },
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
  supportApplication: true,
  _count: { select: { members: true, verifiedContributions: true } },
};

export async function fetchDashboardProjectsBatch(options: {
  take?: number;
  skip?: number;
  query?: string;
  maturity?: string;
  userId?: string;
} = {}): Promise<{ projects: Project[]; hasMore: boolean }> {
  const safeTake = Math.min(
    Math.max(1, options.take ?? DASHBOARD_PROJECT_BATCH_SIZE),
    50
  );
  const safeSkip = Math.max(0, options.skip ?? 0);

  const visibilityFilter = options.userId
    ? {
        OR: [
          { visibility: { in: ["college", "public"] } },
          { ownerId: options.userId },
        ],
      }
    : {
        visibility: { in: ["college", "public"] },
      };

  const andConditions = [
    visibilityFilter,
    ...(options.query
      ? [
          {
            OR: [
              { name: { contains: options.query, mode: "insensitive" } },
              { summary: { contains: options.query, mode: "insensitive" } },
            ],
          },
        ]
      : []),
  ];

  const db = prisma as any;
  const rows: any[] = await db.project.findMany({
    where: {
      archivedAt: null,
      status: { not: "archived" },
      ...(options.maturity ? { maturity: options.maturity } : {}),
      AND: andConditions,
    },
    include: dashboardProjectInclude,
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    skip: safeSkip,
    take: safeTake + 1,
  });

  const hasMore = rows.length > safeTake;
  const projects = rows.slice(0, safeTake).map(mapDashboardProject);
  return { projects, hasMore };
}

export async function fetchAuthorizedArchivedProjects(options: {
  userId: string;
  userRole?: string | null;
  take?: number;
}): Promise<Project[]> {
  if (!options.userId) return [];
  const isAdmin = (options.userRole ?? "").trim().toLowerCase() === "admin";
  const safeTake = Math.min(Math.max(1, options.take ?? 50), 50);

  const db = prisma as any;
  const rows: any[] = await db.project.findMany({
    where: {
      OR: [{ archivedAt: { not: null } }, { status: "archived" }],
      ...(isAdmin ? {} : { ownerId: options.userId }),
    },
    include: dashboardProjectInclude,
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take: safeTake,
  });

  return rows.map(mapDashboardProject);
}
