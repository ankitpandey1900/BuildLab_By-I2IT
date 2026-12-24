import type { Metadata } from "next";
import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeDepartment } from "@/lib/departments";
import type { PublicTeamMemberDTO } from "@/app/api/teams/route";
import { TeamsPage } from "@/components/teams/TeamsPage";

export const metadata: Metadata = {
  title: "Teams | BuildLab by I2IT",
  description: "Meet the BuildLab team head and faculty mentors at I2IT.",
};

export const dynamic = "force-dynamic";

function parseSkills(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
    }
    return [];
  } catch {
    return [];
  }
}

export default async function TeamsRoute() {
  const session = await auth.api.getSession({ headers: await headers() });

  let initialMembers: PublicTeamMemberDTO[] = [];
  let initialLoadFailed = false;

  try {
    const users = await prisma.user.findMany({
      where: {
        role: { in: ["faculty", "lead"] },
        verificationStatus: "VERIFIED",
      },
      select: {
        id: true,
        name: true,
        image: true,
        role: true,
        department: true,
        academicYear: true,
        bio: true,
        skills: true,
      },
      orderBy: [{ role: "asc" }, { name: "asc" }],
    });

    initialMembers = users.map((user) => ({
      id: user.id,
      name: user.name,
      image: user.image,
      role: user.role,
      department: normalizeDepartment(user.department),
      academicYear: user.academicYear,
      bio: user.bio,
      skills: parseSkills(user.skills),
    }));
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2022"
    ) {
      console.warn("Teams SSR: schema column missing in current database, using static fallback.", error.meta);
    } else {
      console.error("Failed to load verified team members for /teams:", error);
      initialLoadFailed = true;
    }
  }

  return (
    <TeamsPage
      isAuthenticated={Boolean(session)}
      userEmail={session?.user?.email ?? undefined}
      initialMembers={initialMembers}
      initialLoadFailed={initialLoadFailed}
    />
  );
}
