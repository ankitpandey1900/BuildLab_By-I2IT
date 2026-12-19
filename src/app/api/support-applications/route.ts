import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  handleApiError,
  readJsonBody,
} from "@/lib/errors";
import { canReviewSupport } from "@/lib/permissions";
import { parseList } from "@/lib/project-access";

export const dynamic = "force-dynamic";

const supportStatusEnum = z.enum([
  "submitted",
  "under_review",
  "changes_requested",
  "approved",
  "declined",
  "deferred",
  "withdrawn",
]);

const submitAppSchema = z.object({
  projectId: z.string().trim().min(1, "projectId is required."),
  problem: z.string().trim().min(1, "Problem statement is required.").max(2000),
  targetAudience: z.string().trim().min(1, "Target audience is required.").max(500),
  requestedSupport: z
    .array(z.string().trim().min(1, "Requested support items cannot be empty.").max(120))
    .min(1, "At least one requested support item is required.")
    .max(15),
  risksAndMitigations: z
    .string()
    .trim()
    .min(1, "Risks and mitigations are required.")
    .max(2000),
  nextMilestone: z.string().trim().min(1, "Next milestone is required.").max(500),
});

const SUBMITTER_MEMBER_ROLES = new Set(["maintainer", "lead"]);

function serializeSupportApplication<T extends { requestedSupport: string }>(application: T) {
  return {
    ...application,
    requestedSupport: parseList(application.requestedSupport),
  };
}

async function getAuthenticatedCaller() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    throw new UnauthorizedError("Sign in required.");
  }

  const caller = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });

  if (!caller) {
    throw new UnauthorizedError("Sign in required.");
  }

  return caller;
}

export async function GET(request: Request) {
  try {
    const caller = await getAuthenticatedCaller();

    const rawStatus = new URL(request.url).searchParams.get("status")?.trim();
    let statusFilter: z.infer<typeof supportStatusEnum> | undefined;
    if (rawStatus) {
      const parsedStatus = supportStatusEnum.safeParse(rawStatus);
      if (!parsedStatus.success) {
        throw new BadRequestError("Invalid support application status filter.");
      }
      statusFilter = parsedStatus.data;
    }

    const isReviewerOrAdmin = canReviewSupport(caller.role);

    const where: Prisma.SupportApplicationWhereInput = {
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(isReviewerOrAdmin
        ? {}
        : {
            project: {
              OR: [
                { ownerId: caller.id },
                {
                  members: {
                    some: {
                      userId: caller.id,
                      OR: [
                        { role: { equals: "maintainer", mode: "insensitive" } },
                        { role: { equals: "lead", mode: "insensitive" } },
                      ],
                    },
                  },
                },
              ],
            },
          }),
    };

    const applications = await prisma.supportApplication.findMany({
      where,
      include: {
        project: {
          select: {
            id: true,
            name: true,
            slug: true,
            ownerId: true,
            repositoryUrl: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return NextResponse.json(applications.map(serializeSupportApplication));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const caller = await getAuthenticatedCaller();

    const body = await readJsonBody(request);
    const parsed = submitAppSchema.parse(body);

    const {
      projectId,
      problem,
      targetAudience,
      requestedSupport,
      risksAndMitigations,
      nextMilestone,
    } = parsed;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        name: true,
        ownerId: true,
        status: true,
        archivedAt: true,
        members: {
          where: { userId: caller.id },
          select: { userId: true, role: true },
        },
      },
    });

    if (!project) {
      throw new NotFoundError("Project not found.");
    }

    const isAuthorizedSubmitter =
      project.ownerId === caller.id ||
      project.members.some((m) =>
        SUBMITTER_MEMBER_ROLES.has(m.role.trim().toLowerCase())
      );

    if (!isAuthorizedSubmitter) {
      throw new ForbiddenError(
        "Only the project owner or project maintainers/leads can submit a community support application."
      );
    }

    if (project.archivedAt !== null || project.status === "archived") {
      throw new BadRequestError("Cannot submit a support application for an archived project.");
    }

    const normalizedSupport = JSON.stringify(Array.from(new Set(requestedSupport)));
    const now = new Date();

    const { application, isResubmission } = await prisma.$transaction(async (tx) => {
      const existing = await tx.supportApplication.findUnique({
        where: { projectId },
        select: { id: true, status: true },
      });

      if (existing?.status === "approved") {
        throw new ConflictError(
          "This project's community support application has already been approved."
        );
      }

      const saved = await tx.supportApplication.upsert({
        where: { projectId },
        update: {
          status: "submitted",
          problem,
          targetAudience,
          requestedSupport: normalizedSupport,
          risksAndMitigations,
          nextMilestone,
          reviewerNotes: null,
          reviewedBy: null,
          decisionDate: null,
          updatedAt: now,
        },
        create: {
          projectId,
          status: "submitted",
          problem,
          targetAudience,
          requestedSupport: normalizedSupport,
          risksAndMitigations,
          nextMilestone,
        },
      });

      await tx.auditEvent.create({
        data: {
          actorId: caller.id,
          action: "support_application.submitted",
          target: saved.id,
          metadata: {
            projectId,
            projectName: project.name,
            isResubmission: Boolean(existing),
          },
        },
      });

      return { application: saved, isResubmission: Boolean(existing) };
    });

    return NextResponse.json(serializeSupportApplication(application), {
      status: isResubmission ? 200 : 201,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
