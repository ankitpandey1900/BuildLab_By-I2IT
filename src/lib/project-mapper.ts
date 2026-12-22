import type { Project, ProjectReadme } from "@/types";

export function parseJsonList(value?: string | null): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function parseProjectReadme(raw?: string | null): ProjectReadme | undefined {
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

export function toSafeHandle(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ".")
      .replace(/^\.+|\.+$/g, "") || "contributor"
  );
}

export interface MapProjectOptions {
  isoLastActivity?: boolean;
  safeOwnerHandle?: boolean;
}

/**
 * Maps a database Project record (with owner, members, tasks, optional supportApplication, and _count)
 * into the shared UI Project shape without pulling Prisma into client/test bundles.
 */
export function mapProjectRecord(project: any, options: MapProjectOptions = {}): Project {
  const projectTasks = Array.isArray(project.tasks) ? project.tasks : [];
  const mappedTasks = projectTasks.map((t: any) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    difficulty: t.difficulty as "beginner" | "intermediate" | "advanced",
    status: t.status as "open" | "claimed" | "in_progress" | "resolved",
    linkedRole: t.role ?? undefined,
    tags: [],
    suggestedFiles: parseJsonList(t.suggestedFiles),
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

  const roleNames = parseJsonList(project.teamNeeds);
  const openRoles = roleNames.map((role: string) => ({
    role,
    count: 1,
    description: `Looking for a ${role}.`,
    problems: mappedTasks.filter(
      (t: any) => !t.linkedRole || t.linkedRole.toLowerCase() === role.toLowerCase()
    ),
  }));

  const membersList = Array.isArray(project.members) ? project.members : [];
  const ownerIncludedInMembers = Boolean(
    project.owner?.id && membersList.some((m: any) => m.userId === project.owner.id)
  );
  const memberCount = project._count?.members ?? membersList.length;
  const collaboratorsCount = ownerIncludedInMembers ? memberCount : memberCount + 1;

  const isArchived =
    (project.archivedAt !== null && project.archivedAt !== undefined) ||
    project.status === "archived";

  const isCommunitySupported =
    project.supportApplication?.status === "approved" ||
    project.track === "community_supported";

  const updatedDate =
    project.updatedAt instanceof Date
      ? project.updatedAt
      : new Date(project.updatedAt ?? Date.now());

  const ownerHandle = options.safeOwnerHandle
    ? toSafeHandle(project.owner.name)
    : project.owner.emailVerified
    ? project.owner.name.toLowerCase().replace(/\s+/g, "-")
    : "member";

  return {
    id: project.id,
    name: project.name,
    slug: project.slug,
    summary: project.summary,
    problemStatement: project.problemStatement,
    track: (isCommunitySupported ? "community_supported" : "independent") as Project["track"],
    maturity: (isArchived ? "archived" : project.maturity) as Project["maturity"],
    visibility: project.visibility as Project["visibility"],
    repoUrl: project.repositoryUrl ?? undefined,
    license: project.license ?? undefined,
    contributionGuide: project.contributionGuide ?? undefined,
    skills: parseJsonList(project.skills),
    currentStack: parseJsonList(project.skills),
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
          requestedSupport: parseJsonList(project.supportApplication.requestedSupport),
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
      username: ownerHandle,
      collegeVerified: project.owner.emailVerified,
      avatarUrl:
        project.owner.image ??
        `https://ui-avatars.com/api/?name=${encodeURIComponent(project.owner.name)}&background=222&color=fff`,
      branchOrMajor: project.owner.branchYear || "I2IT student",
    },
    collaboratorsCount,
    verifiedCommitsCount: project._count?.verifiedContributions ?? 0,
    lastActivity: options.isoLastActivity
      ? updatedDate.toISOString()
      : updatedDate.toLocaleDateString(),
    createdAt:
      project.createdAt instanceof Date
        ? project.createdAt.toISOString().slice(0, 10)
        : String(project.createdAt).slice(0, 10),
    members: membersList.map((m: any) => ({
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
