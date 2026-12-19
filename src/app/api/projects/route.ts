import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  DASHBOARD_PROJECT_BATCH_SIZE,
  fetchDashboardProjectsBatch,
} from "@/lib/dashboard-projects";
import {
  UnauthorizedError,
  handleApiError,
  readJsonBody,
} from "@/lib/errors";

const projectSchema = z.object({
  name: z.string().trim().min(3, "Project name must be at least 3 characters.").max(120),
  summary: z.string().trim().min(20, "Project summary must be at least 20 characters.").max(500),
  status: z.enum(["idea", "prototype", "active", "maintenance"]),
  problemStatement: z.string().trim().max(3000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  skills: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  teamNeeds: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  visibility: z.enum(["college", "public", "private"]).default("college"),
  repositoryUrl: z
    .string()
    .trim()
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Repository URL must be a valid http:// or https:// URL." }
    )
    .optional(),
  license: z.string().trim().max(120).optional(),
  contributionGuide: z.string().trim().max(3000).optional(),
  readme: z.string().max(100000).optional().nullable(),
  links: z.array(z.string().url()).max(12).default([]),
});

export async function GET(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      throw new UnauthorizedError("Sign in required.");
    }

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim();
    const maturity = searchParams.get("maturity") ?? undefined;
    const format = searchParams.get("format");
    const skip = Math.max(0, Number(searchParams.get("skip") ?? 0) || 0);
    const defaultTake = format === "dashboard" ? DASHBOARD_PROJECT_BATCH_SIZE : 24;
    const take = Math.min(
      Math.max(1, Number(searchParams.get("take") ?? defaultTake) || defaultTake),
      50
    );

    if (format === "dashboard") {
      const batch = await fetchDashboardProjectsBatch({
        take,
        skip,
        query,
        maturity,
        userId: session.user.id,
      });
      return NextResponse.json(batch);
    }

    const projects = await prisma.project.findMany({
      where: {
        archivedAt: null,
        status: { not: "archived" },
        AND: [
          {
            OR: [
              { visibility: { in: ["college", "public"] } },
              { ownerId: session.user.id },
            ],
          },
          ...(query
            ? [
                {
                  OR: [
                    { name: { contains: query, mode: "insensitive" as const } },
                    { summary: { contains: query, mode: "insensitive" as const } },
                  ],
                },
              ]
            : []),
        ],
        ...(maturity ? { maturity } : {}),
      },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            image: true,
            branchYear: true,
            department: true,
            emailVerified: true,
          },
        },
        _count: { select: { members: true } },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      skip,
      take,
    });
    return NextResponse.json(projects);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const sessionUserId = session?.user?.id;
    if (!sessionUserId) {
      throw new UnauthorizedError("Sign in required.");
    }

    const creator = await prisma.user.findUnique({
      where: { id: sessionUserId },
      select: {
        id: true,
        department: true,
      },
    });
    if (!creator) {
      throw new UnauthorizedError("Sign in required.");
    }

    const rawBody = await readJsonBody(request);
    const data = projectSchema.parse(rawBody);

    const slugBase =
      data.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "project";
    const slug = `${slugBase}-${crypto.randomUUID().slice(0, 8)}`;
    const normalizedReadme =
      typeof data.readme === "string" && data.readme.trim().length > 0
        ? data.readme
        : null;

    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          ownerId: creator.id,
          name: data.name,
          slug,
          summary: data.summary,
          problemStatement: data.problemStatement ?? "",
          status: data.status,
          maturity: data.status,
          tags: JSON.stringify(data.tags),
          skills: JSON.stringify(data.skills),
          teamNeeds: JSON.stringify(data.teamNeeds),
          visibility: data.visibility,
          repositoryUrl: data.repositoryUrl || null,
          license: data.license || null,
          contributionGuide: data.contributionGuide || null,
          readme: normalizedReadme,
          links: JSON.stringify(data.links),
        },
      });

      await tx.projectMember.create({
        data: {
          projectId: created.id,
          userId: creator.id,
          role: "lead",
        },
      });

      await tx.auditEvent.create({
        data: {
          actorId: creator.id,
          action: "project.created",
          target: created.id,
          metadata: {
            name: created.name,
            slug: created.slug,
            maturity: created.maturity,
            visibility: created.visibility,
            ...(creator.department ? { department: creator.department } : {}),
          },
        },
      });

      return tx.project.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          owner: {
            select: {
              id: true,
              name: true,
              image: true,
              branchYear: true,
              department: true,
              emailVerified: true,
            },
          },
          members: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  image: true,
                  department: true,
                },
              },
            },
          },
          _count: {
            select: {
              members: true,
              verifiedContributions: true,
            },
          },
        },
      });
    });

    return NextResponse.json(project, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
