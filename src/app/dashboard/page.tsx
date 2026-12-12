import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { App } from "@/App";
import { CollaborationRequest, Project, StudentProfile } from "@/types";
import { prisma } from "@/lib/prisma";
import { parseList } from "@/lib/project-access";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const userId = session.user.id;
  const db = prisma as any;

  const [
    activeUser,
    rawContributions,
    githubAccount,
    requests,
    rawNotifications,
    rawProjects,
  ] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    db.verifiedContribution.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.account.findFirst({
      where: { userId, providerId: "github" },
      select: { accountId: true, accessToken: true },
    }),
    prisma.collaborationRequest.findMany({
      where: {
        OR: [
          { applicantId: userId },
          {
            project: {
              OR: [
                { ownerId: userId },
                { members: { some: { userId, role: "maintainer" } } },
              ],
            },
          },
        ],
      },
      include: {
        project: { select: { id: true, name: true } },
        applicant: {
          select: { id: true, name: true, email: true, image: true, skills: true, emailVerified: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
    db.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    db.project.findMany({
      where: {
        archivedAt: null,
      },
      include: {
        owner: { select: { id: true, name: true, image: true, branchYear: true, emailVerified: true } },
        members: { include: { user: { select: { id: true, name: true, image: true } } } },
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
        supportApplication: true,
        _count: { select: { members: true, verifiedContributions: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
  ]);

  if (!activeUser) redirect("/sign-in");

  const decodeList = (value?: string | null) => {
    try {
      return value ? JSON.parse(value) : [];
    } catch {
      return [];
    }
  };

  const dbUser = activeUser as any;
  const githubUsername =
    githubAccount && !githubAccount.accessToken && !/^\d+$/.test(githubAccount.accountId)
      ? githubAccount.accountId
      : undefined;

  const mappedContributions = (rawContributions as any[]).map((c: any) => ({
    id: c.id,
    type: c.type,
    title: c.title,
    repo: c.repo,
    verifiedByGitHub: Boolean(c.verifiedByGitHub),
    source: c.source,
    createdAt: new Date(c.createdAt).toISOString(),
    externalUrl: c.externalUrl ?? undefined,
    sha: c.sha ?? undefined,
    details: c.details ?? undefined,
    date: new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(c.createdAt)),
  }));

  const profile: StudentProfile = {
    id: dbUser.id,
    name: dbUser.name,
    username: dbUser.email.split("@")[0],
    email: dbUser.email,
    collegeVerified: dbUser.verificationStatus === "VERIFIED",
    collegeOrgId: dbUser.branchYear ?? "",
    githubConnected: Boolean(githubAccount),
    githubUsername,
    avatarUrl: dbUser.image || `https://ui-avatars.com/api/?name=${encodeURIComponent(dbUser.name)}&background=222&color=fff`,
    bio: dbUser.bio ?? "",
    skills: decodeList(dbUser.skills),
    interests: decodeList(dbUser.interests),
    weeklyAvailabilityHours: dbUser.availability ?? 0,
    joinedDate: new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(dbUser.createdAt || new Date()),
    verifiedContributions: mappedContributions,
    role: dbUser.role || "student",
    verificationStatus: dbUser.verificationStatus || "UNVERIFIED",
    prnNumber: dbUser.prnNumber ?? undefined,
    rollNumber: dbUser.rollNumber ?? undefined,
    department: dbUser.department ?? undefined,
    academicYear: dbUser.academicYear ?? undefined,
    rejectionReason: dbUser.rejectionReason ?? undefined,
    verifiedAt: dbUser.verifiedAt ? dbUser.verifiedAt.toISOString() : undefined,
    isGuest: false,
  };

  const collaborationRequests: CollaborationRequest[] = requests.map((request: any) => ({
    id: request.id,
    projectId: request.projectId,
    projectName: request.project.name,
    role: request.role,
    message: request.message,
    status: request.status as CollaborationRequest["status"],
    submittedAt: request.createdAt.toLocaleDateString(),
    applicant: {
      id: request.applicant.id,
      name: request.applicant.name,
      username: request.applicant.email.split("@")[0],
      avatarUrl: request.applicant.image ?? `https://ui-avatars.com/api/?name=${encodeURIComponent(request.applicant.name)}&background=222&color=fff`,
      skills: parseList(request.applicant.skills),
      collegeVerified: request.applicant.emailVerified,
    },
  }));

  const notifications = (rawNotifications as any[]).map((n: any) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    href: n.href,
    readAt: n.readAt ? (n.readAt instanceof Date ? n.readAt.toISOString() : n.readAt) : null,
    createdAt: n.createdAt instanceof Date ? n.createdAt.toISOString() : n.createdAt,
  }));

  const directory: Project[] = (rawProjects as any[]).map((project) => {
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
      problems: mappedTasks.filter((t: any) => !t.linkedRole || t.linkedRole.toLowerCase() === role.toLowerCase()),
    }));

    return {
      id: project.id,
      name: project.name,
      slug: project.slug,
      summary: project.summary,
      problemStatement: project.problemStatement,
      track: (project.supportApplication?.status === "approved" ? "community_supported" : "independent") as Project["track"],
      maturity: project.maturity as Project["maturity"],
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
      readme: project.readme
        ? typeof project.readme === "string" && project.readme.startsWith("{")
          ? JSON.parse(project.readme)
          : { rawMarkdown: project.readme }
        : undefined,
      supportApplication: project.supportApplication
        ? {
            id: project.supportApplication.id,
            status: project.supportApplication.status as any,
            problem: project.supportApplication.problem,
            targetAudience: project.supportApplication.targetAudience,
            requestedSupport: decodeList(project.supportApplication.requestedSupport),
            risksAndMitigations: project.supportApplication.risksAndMitigations,
            nextMilestone: project.supportApplication.nextMilestone,
            submittedAt: new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(
              new Date(project.supportApplication.createdAt)
            ),
            reviewerNotes: project.supportApplication.reviewerNotes ?? undefined,
            reviewedBy: project.supportApplication.reviewedBy ?? undefined,
            decisionDate: project.supportApplication.decisionDate
              ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(
                  new Date(project.supportApplication.decisionDate)
                )
              : undefined,
          }
        : undefined,
      owner: {
        id: project.owner.id,
        name: project.owner.name,
        username: project.owner.emailVerified ? project.owner.name.toLowerCase().replace(/\s+/g, "-") : "member",
        collegeVerified: project.owner.emailVerified,
        avatarUrl:
          project.owner.image ??
          `https://ui-avatars.com/api/?name=${encodeURIComponent(project.owner.name)}&background=222&color=fff`,
        branchOrMajor: project.owner.branchYear || "I2IT student",
      },
      collaboratorsCount: (project._count?.members ?? 0) + 1,
      verifiedCommitsCount: project._count?.verifiedContributions ?? 0,
      lastActivity: project.updatedAt.toLocaleDateString(),
      createdAt: project.createdAt.toISOString().slice(0, 10),
      members: (project.members || []).map((m: any) => ({
        id: m.id,
        userId: m.userId,
        role: m.role,
        user: { id: m.user?.id, name: m.user?.name, avatarUrl: m.user?.image ?? undefined },
      })),
    };
  });

  return (
    <App
      initialUser={profile}
      initialProjects={directory}
      initialRequests={collaborationRequests}
      initialNotifications={notifications}
    />
  );
}
