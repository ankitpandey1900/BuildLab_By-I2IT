import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseList } from "@/lib/project-access";
import { ChatPageClient } from "@/components/chat/ChatPageClient";
import type { NotificationItem, StudentProfile } from "@/types";

export const dynamic = "force-dynamic";

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ mentor?: string; scope?: string; projectId?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  const resolvedSearchParams = await searchParams;
  const initialMentorId = resolvedSearchParams.mentor?.trim() || null;
  const initialProjectId = resolvedSearchParams.projectId?.trim() || null;
  const rawScope = resolvedSearchParams.scope?.trim().toLowerCase();
  const initialWorkspaceMode =
    rawScope === "owner" || rawScope === "mentor" || rawScope === "mentee" || rawScope === "direct"
      ? rawScope
      : null;

  const [dbUser, rawNotifications] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        role: true,
        bio: true,
        branchYear: true,
        skills: true,
        interests: true,
        availability: true,
        verificationStatus: true,
        department: true,
        academicYear: true,
        createdAt: true,
      },
    }),
    prisma.notification.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        href: true,
        readAt: true,
        createdAt: true,
      },
    }),
  ]);

  if (!dbUser) {
    redirect("/sign-in");
  }

  const profile: StudentProfile = {
    id: dbUser.id,
    name: dbUser.name,
    username: dbUser.email.split("@")[0],
    email: dbUser.email,
    collegeVerified: dbUser.verificationStatus === "VERIFIED",
    collegeOrgId: dbUser.branchYear ?? "",
    githubConnected: false,
    avatarUrl:
      dbUser.image ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(dbUser.name)}&background=222&color=fff`,
    bio: dbUser.bio ?? "",
    skills: parseList(dbUser.skills),
    interests: parseList(dbUser.interests),
    weeklyAvailabilityHours: dbUser.availability ?? 0,
    joinedDate: new Intl.DateTimeFormat("en", {
      month: "short",
      year: "numeric",
    }).format(dbUser.createdAt),
    verifiedContributions: [],
    role: dbUser.role || "student",
    verificationStatus: dbUser.verificationStatus,
    department: dbUser.department ?? undefined,
    academicYear: dbUser.academicYear ?? undefined,
    isGuest: false,
  };

  const notifications: NotificationItem[] = rawNotifications.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    href: n.href,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  }));

  return (
    <ChatPageClient
      currentUser={profile}
      initialNotifications={notifications}
      initialMentorId={initialMentorId}
      initialProjectId={initialProjectId}
      initialWorkspaceMode={initialWorkspaceMode}
    />
  );
}
