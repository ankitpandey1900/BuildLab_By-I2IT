import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { App } from "@/App";
import { CollaborationRequest, StudentProfile } from "@/types";
import { prisma } from "@/lib/prisma";
import { parseList } from "@/lib/project-access";
import {
  DASHBOARD_PROJECT_BATCH_SIZE,
  fetchAuthorizedArchivedProjects,
  fetchDashboardProjectsBatch,
} from "@/lib/dashboard-projects";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<{ project?: string }>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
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
    projectBatch,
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
    fetchDashboardProjectsBatch({
      take: DASHBOARD_PROJECT_BATCH_SIZE,
      skip: 0,
      userId,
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
  const archivedProjects = await fetchAuthorizedArchivedProjects({
    userId,
    userRole: dbUser.role,
  });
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

  return (
    <App
      initialUser={profile}
      initialProjects={projectBatch.projects}
      initialArchivedProjects={archivedProjects}
      initialHasMoreProjects={projectBatch.hasMore}
      initialRequests={collaborationRequests}
      initialNotifications={notifications}
      initialProjectSlug={resolvedSearchParams?.project}
    />
  );
}
