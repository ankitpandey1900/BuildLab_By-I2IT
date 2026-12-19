import { headers } from "next/headers";
import { NextResponse } from "next/server";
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

const decisionSchema = z.object({
  status: z.enum(["accepted", "declined", "changes_requested"]),
  note: z.string().trim().max(1000).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      throw new UnauthorizedError("Sign in required.");
    }

    const { id: rawId } = await params;
    const id = rawId?.trim();
    if (!id) {
      throw new BadRequestError("Collaboration request ID is required.");
    }

    const rawBody = await readJsonBody(request);
    const parsedData = decisionSchema.parse(rawBody);

    const collaborationRequest = await prisma.collaborationRequest.findUnique({
      where: { id },
      include: {
        project: {
          include: {
            members: { where: { userId: session.user.id, role: "maintainer" } },
          },
        },
      },
    });
    if (!collaborationRequest) {
      throw new NotFoundError("Request not found.");
    }

    const canDecide =
      collaborationRequest.project.ownerId === session.user.id ||
      collaborationRequest.project.members.length > 0;
    if (!canDecide) {
      throw new ForbiddenError(
        "Only a project owner or maintainer can decide this request."
      );
    }

    if (
      collaborationRequest.project.archivedAt !== null ||
      collaborationRequest.project.status === "archived"
    ) {
      throw new ConflictError(
        "Archived projects cannot process collaboration decisions until they are restored."
      );
    }

    if (
      collaborationRequest.status !== "pending" &&
      collaborationRequest.status !== "changes_requested"
    ) {
      throw new ConflictError("This request already has a final decision.");
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Lock the parent Project row for the duration of the transaction so a
      // concurrent archive (DELETE /api/projects/[id]) cannot commit under
      // READ COMMITTED while this collaboration decision is in flight.
      const [lockedProject] = await tx.$queryRaw<
        Array<{ archivedAt: Date | null; status: string }>
      >`SELECT "archivedAt", "status" FROM "Project" WHERE "id" = ${collaborationRequest.projectId} FOR UPDATE`;

      if (!lockedProject) {
        throw new NotFoundError("Project not found.");
      }

      if (
        lockedProject.archivedAt !== null ||
        lockedProject.status === "archived"
      ) {
        throw new ConflictError(
          "Archived projects cannot process collaboration decisions until they are restored."
        );
      }

      const updateResult = await tx.collaborationRequest.updateMany({
        where: {
          id,
          status: { in: ["pending", "changes_requested"] },
          project: {
            archivedAt: null,
            status: { not: "archived" },
          },
        },
        data: {
          status: parsedData.status,
          updatedAt: new Date(),
        },
      });

      if (updateResult.count === 0) {
        throw new ConflictError(
          "This request cannot be decided because it already has a final decision or its project is archived."
        );
      }

      await tx.collaborationActivity.create({
        data: {
          requestId: id,
          actorId: session.user.id,
          action: parsedData.status,
          note: parsedData.note,
        },
      });

      if (parsedData.status === "accepted") {
        await tx.projectMember.upsert({
          where: {
            projectId_userId: {
              projectId: collaborationRequest.projectId,
              userId: collaborationRequest.applicantId,
            },
          },
          create: {
            projectId: collaborationRequest.projectId,
            userId: collaborationRequest.applicantId,
            role: collaborationRequest.role,
          },
          update: {
            role: collaborationRequest.role,
          },
        });
      }

      await tx.$executeRaw`INSERT INTO "Notification" ("id", "userId", "type", "title", "body", "href", "createdAt") VALUES (${crypto.randomUUID()}, ${collaborationRequest.applicantId}, 'collaboration_decision', 'Collaboration request updated', ${`Your application for "${collaborationRequest.role}" on "${collaborationRequest.project.name}" was ${parsedData.status.replace("_", " ")}.`}, '/dashboard', NOW())`;

      await tx.auditEvent.create({
        data: {
          actorId: session.user.id,
          action: `collaboration.${parsedData.status}`,
          target: id,
          metadata: {
            projectId: collaborationRequest.projectId,
            applicantId: collaborationRequest.applicantId,
            role: collaborationRequest.role,
          },
        },
      });

      return tx.collaborationRequest.findUniqueOrThrow({
        where: { id },
        include: { activities: { orderBy: { createdAt: "asc" } } },
      });
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
