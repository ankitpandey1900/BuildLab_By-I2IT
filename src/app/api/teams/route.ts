import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeDepartment } from "@/lib/departments";
import { handleApiError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export interface PublicTeamMemberDTO {
  id: string;
  name: string;
  image: string | null;
  role: string;
  department: string | null;
  academicYear: string | null;
  bio: string;
  skills: string[];
}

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

export async function GET() {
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

    const members: PublicTeamMemberDTO[] = users.map((user) => ({
      id: user.id,
      name: user.name,
      image: user.image,
      role: user.role,
      department: normalizeDepartment(user.department),
      academicYear: user.academicYear,
      bio: user.bio,
      skills: parseSkills(user.skills),
    }));

    return NextResponse.json({ members }, { status: 200 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2022"
    ) {
      console.warn("Teams API: schema column missing in current database, returning empty list for fallback.", error.meta);
      return NextResponse.json({ members: [] }, { status: 200 });
    }
    return handleApiError(error);
  }
}
