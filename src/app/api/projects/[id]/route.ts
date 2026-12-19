import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  canArchiveProject,
  canManageProject,
  canRestoreProject,
} from "@/lib/project-access";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  handleApiError,
  readJsonBody,
} from "@/lib/errors";
import { invalidateChatAuthCache } from "@/lib/services/chat-message.service";

const RESTORABLE_STATUSES = [
  "idea",
  "prototype",
  "active",
  "maintenance",
  "paused",
] as const;

const updateSchema = z.object({
  name: z.string().trim().min(3).max(120).optional(),
  summary: z.string().trim().min(20).max(500).optional(),
  problemStatement: z.string().trim().max(3000).optional(),
  maturity: z.enum(["idea", "prototype", "active", "maintenance", "paused"]).optional(),
  visibility: z.enum(["college", "public", "private"]).optional(),
  repositoryUrl: z
    .string()
    .trim()
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const parsedUrl = new URL(val);
          return parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Repository URL must be a valid http:// or https:// URL." }
    )
    .nullable()
    .optional(),
  license: z.string().trim().max(120).nullable().optional(),
  contributionGuide: z.string().trim().max(3000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  teamNeeds: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  links: z.array(z.string().url()).max(12).optional(),
  readme: z.string().optional(),
  handoverFlagged: z.boolean().optional(),
  restore: z.boolean().optional(),
});

async function loadProjectAndCaller(rawId: string) {
  const id = rawId?.trim();
  if (!id) {
    throw new BadRequestError("Project ID is required.");
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    throw new UnauthorizedError("Sign in required.");
  }

  const [user, project] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, role: true },
    }),
    prisma.project.findUnique({
      where: { id },
      include: {
        members: {
          where: { userId: session.user.id },
          select: { userId: true, role: true },
        },
      },
    }),
  ]);

  if (!user) {
    throw new UnauthorizedError("Sign in required.");
  }
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  return { id, user, project };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await params;
    const { id, user, project } = await loadProjectAndCaller(rawId);

    const rawBody = await readJsonBody(request);
    const parsed = updateSchema.parse(rawBody);

    if (parsed.restore === true) {
      if (!canRestoreProject(user, project)) {
        throw new ForbiddenError(
          "Only the project owner or an admin can restore this project."
        );
      }

      const isArchived =
        project.archivedAt !== null || project.status === "archived";
      if (!isArchived) {
        throw new ConflictError("This project is not archived.");
      }

      const restoredStatus = RESTORABLE_STATUSES.includes(
        project.maturity as (typeof RESTORABLE_STATUSES)[number]
      )
        ? project.maturity
        : "active";

      const restoredProject = await prisma.$transaction(async (tx) => {
        const result = await tx.project.updateMany({
          where: {
            id,
            OR: [{ archivedAt: { not: null } }, { status: "archived" }],
          },
          data: {
            archivedAt: null,
            status: restoredStatus,
          },
        });

        if (result.count === 0) {
          throw new ConflictError("This project has already been restored.");
        }

        const updated = await tx.project.findUniqueOrThrow({
          where: { id },
        });

        await tx.auditEvent.create({
          data: {
            actorId: user.id,
            action: "project.restored",
            target: id,
            metadata: {
              name: updated.name,
              restoredStatus,
              previousStatus: project.status,
            },
          },
        });

        return updated;
      });

      invalidateChatAuthCache({ projectId: id });
      return NextResponse.json(restoredProject);
    }

    const isMaintainer = project.members.some(
      (m) => m.role.trim().toLowerCase() === "maintainer"
    );
    if (!canManageProject(user, project) && !isMaintainer) {
      throw new ForbiddenError("You cannot manage this project.");
    }

    if (project.archivedAt !== null || project.status === "archived") {
      throw new ConflictError(
        "Archived projects cannot be edited until they are restored."
      );
    }

    const { restore: _ignoredRestore, ...updateFields } = parsed;

    const updatedProject = await prisma.project.update({
      where: { id },
      data: {
        ...updateFields,
        repositoryUrl:
          updateFields.repositoryUrl === ""
            ? null
            : updateFields.repositoryUrl,
        status: updateFields.maturity ?? undefined,
        tags: updateFields.tags ? JSON.stringify(updateFields.tags) : undefined,
        skills: updateFields.skills ? JSON.stringify(updateFields.skills) : undefined,
        teamNeeds: updateFields.teamNeeds
          ? JSON.stringify(updateFields.teamNeeds)
          : undefined,
        links: updateFields.links ? JSON.stringify(updateFields.links) : undefined,
      },
    });

    await prisma.auditEvent.create({
      data: {
        actorId: user.id,
        action: "project.updated",
        target: id,
        metadata: { name: updatedProject.name },
      },
    });

    return NextResponse.json(updatedProject);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await params;
    const { id, user, project } = await loadProjectAndCaller(rawId);

    if (!canArchiveProject(user, project)) {
      throw new ForbiddenError(
        "Only the project owner or an admin can archive this project."
      );
    }

    if (project.archivedAt !== null || project.status === "archived") {
      throw new ConflictError("This project is already archived.");
    }

    const archivedAt = new Date();
    const archivedProject = await prisma.$transaction(async (tx) => {
      const result = await tx.project.updateMany({
        where: {
          id,
          archivedAt: null,
          status: { not: "archived" },
        },
        data: {
          archivedAt,
          status: "archived",
        },
      });

      if (result.count === 0) {
        throw new ConflictError("This project has already been archived.");
      }

      const updated = await tx.project.findUniqueOrThrow({
        where: { id },
      });

      await tx.auditEvent.create({
        data: {
          actorId: user.id,
          action: "project.archived",
          target: id,
          metadata: {
            name: updated.name,
            previousStatus: project.status,
            archivedAt: archivedAt.toISOString(),
          },
        },
      });

      return updated;
    });

    invalidateChatAuthCache({ projectId: id });
    return NextResponse.json(archivedProject);
  } catch (error) {
    return handleApiError(error);
  }
}
