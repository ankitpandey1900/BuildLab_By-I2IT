import { prisma } from "@/lib/prisma";
import { parseList } from "@/lib/project-access";
import type { Project, ProjectReadme } from "@/types";

export const DASHBOARD_PROJECT_BATCH_SIZE = 18;
export const DASHBOARD_PROJECT_PAGE_SIZE = 9;

function decodeList(value?: string | null): string[] {
  try {
    return value ? JSON.parse(value) : [];
  } catch {
    return [];
  }
}

function parseProjectReadme(raw?: string | null): ProjectReadme | undefined {
  if (!raw) return undefined;
  if (typeof raw === "string" && raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as ProjectReadme;
      }
      return { rawMarkdown: raw };
    } catch {
      return { rawMarkdown: raw };
    }
  }
  return { rawMarkdown: raw };
}

export function mapDashboardProject(project: any): Project {
  const projectTasks = Array.isArray(project.tasks) ? project.tasks : [];
  const mappedTasks = projectTasks.map((t: any) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    difficulty: t.difficulty as "beginner" | "intermediate" | "advanced",
    status: t.status as "open" | "claimed" | "in_progress" | "resolved",
    linkedRole: t.role ?? undefined,
    tags: [],
    suggestedFiles: parseList(t.suggestedFiles),
    assigneeId: t.assigneeId ?? undefined,
    assignee: t.assignee
      ? {
          id: t.assignee.id,
          name: t.assignee.name,
          avatarUrl: t.assignee.image ?? undefined,
        }
      : undefined,
    mentorId: t.mentorId ?? undefined,
    mentor: t.mentor
      ? {
          id: t.mentor.id,
          name: t.mentor.name,
          avatarUrl: t.mentor.image ?? undefined,
        }
      : undefined,
  }));

  const roleNames = parseList(project.teamNeeds);
  const openRoles = roleNames.map((role: string) => ({
    role,
    count: 1,
    description: `Looking for a ${role}.`,
    problems: mappedTasks.filter(
      (t: any) =>
        !t.linkedRole || t.linkedRole.toLowerCase() === role.toLowerCase()
    ),
  }));

  const membersList = Array.isArray(project.members) ? project.members : [];
  const ownerIncludedInMembers = Boolean(
    project.owner?.id &&
      membersList.some((m: any) => m.userId === project.owner.id)
  );
  const memberCount = project._count?.members ?? membersList.length;
  const collaboratorsCount = ownerIncludedInMembers
    ? memberCount
    : memberCount + 1;

  const isArchived =
    (project.archivedAt !== null && project.archivedAt !== undefined) ||
    project.status === "archived";

  return {
    id: project.id,
    name: project.name,
    slug: project.slug,
    summary: project.summary,
    problemStatement: project.problemStatement,
    track: (project.supportApplication?.status === "approved"
      ? "community_supported"
      : "independent") as Project["track"],
    maturity: (isArchived ? "archived" : project.maturity) as Project["maturity"],
    visibility: project.visibility as Project["visibility"],
    repoUrl: project.repositoryUrl ?? undefined,
    license: project.license ?? undefined,
    contributionGuide: project.contributionGuide ?? undefined,
    skills: parseList(project.skills),
    currentStack: parseList(project.skills),
    openRoles,
    tasks: mappedTasks,
    firstIssues: [],
    handoverFlagged: Boolean(project.handoverFlagged),
    readme: parseProjectReadme(project.readme),
    supportApplication: project.supportApplication
      ? {
          id: project.supportApplication.id,
          status: project.supportApplication.status as any,
          problem: project.supportApplication.problem,
          targetAudience: project.supportApplication.targetAudience,
          requestedSupport: decodeList(
            project.supportApplication.requestedSupport
          ),
          risksAndMitigations: project.supportApplication.risksAndMitigations,
          nextMilestone: project.supportApplication.nextMilestone,
          submittedAt: new Intl.DateTimeFormat("en", {
            month: "short",
            day: "numeric",
          }).format(new Date(project.supportApplication.createdAt)),
          reviewerNotes: project.supportApplication.reviewerNotes ?? undefined,
          reviewedBy: project.supportApplication.reviewedBy ?? undefined,
          decisionDate: project.supportApplication.decisionDate
            ? new Intl.DateTimeFormat("en", {
                month: "short",
                day: "numeric",
              }).format(new Date(project.supportApplication.decisionDate))
            : undefined,
        }
      : undefined,
    owner: {
      id: project.owner.id,
      name: project.owner.name,
      username: project.owner.emailVerified
        ? project.owner.name.toLowerCase().replace(/\s+/g, "-")
        : "member",
      collegeVerified: project.owner.emailVerified,
      avatarUrl:
        project.owner.image ??
        `https://ui-avatars.com/api/?name=${encodeURIComponent(project.owner.name)}&background=222&color=fff`,
      branchOrMajor: project.owner.branchYear || "I2IT student",
    },
    collaboratorsCount,
    verifiedCommitsCount: project._count?.verifiedContributions ?? 0,
    lastActivity:
      project.updatedAt instanceof Date
        ? project.updatedAt.toLocaleDateString()
        : new Date(project.updatedAt).toLocaleDateString(),
    createdAt:
      project.createdAt instanceof Date
        ? project.createdAt.toISOString().slice(0, 10)
        : String(project.createdAt).slice(0, 10),
    members: (project.members || []).map((m: any) => ({
      id: m.id,
      userId: m.userId,
      role: m.role,
      user: {
        id: m.user?.id,
        name: m.user?.name,
        avatarUrl: m.user?.image ?? undefined,
      },
    })),
  };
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
