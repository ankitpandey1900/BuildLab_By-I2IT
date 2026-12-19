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
import { canReviewSupport } from "@/lib/permissions";
import { parseList } from "@/lib/project-access";

export const dynamic = "force-dynamic";

const REVIEWABLE_STATUSES = ["submitted", "under_review"] as const;
const MIN_NEGATIVE_DECISION_NOTES_LENGTH = 10;

const decisionSchema = z
  .object({
    decision: z.enum(["approved", "changes_requested", "declined"]),
    notes: z.string().trim().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "changes_requested" || data.decision === "declined") {
      if (!data.notes || data.notes.length < MIN_NEGATIVE_DECISION_NOTES_LENGTH) {
        ctx.addIssue({
          code: "custom",
          path: ["notes"],
          message: `Reviewer notes of at least ${MIN_NEGATIVE_DECISION_NOTES_LENGTH} characters are required when ${data.decision === "changes_requested" ? "requesting changes" : "declining an application"}.`,
        });
      }
    }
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

    const caller = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, name: true, role: true },
    });

    if (!caller) {
      throw new UnauthorizedError("Sign in required.");
    }

    if (!canReviewSupport(caller.role)) {
      throw new ForbiddenError(
        "Forbidden. Only reviewers, moderators, or admins can review support applications."
      );
    }

    const { id: rawId } = await params;
    const id = rawId?.trim();
    if (!id) {
      throw new BadRequestError("Application ID is required.");
    }

    const body = await readJsonBody(request);
    const parsed = decisionSchema.parse(body);
    const { decision, notes } = parsed;

    // Look up application by id or by projectId
    const applicationInclude = {
      project: {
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
      },
    } as const;

    let application = await prisma.supportApplication.findUnique({
      where: { id },
      include: applicationInclude,
    });

    if (!application) {
      application = await prisma.supportApplication.findFirst({
        where: { projectId: id },
        include: applicationInclude,
      });
    }

    if (!application) {
      throw new NotFoundError("Application not found.");
    }

    // Conflict-of-interest protection: owners and project members cannot review their own project
    const hasConflictOfInterest =
      application.project.ownerId === caller.id ||
      application.project.members.length > 0;

    if (hasConflictOfInterest) {
      throw new ForbiddenError(
        "Forbidden. Reviewers cannot evaluate a support application for a project they own or belong to."
      );
    }

    if (
      application.project.archivedAt !== null ||
      application.project.status === "archived"
    ) {
      throw new ConflictError(
        "Cannot record a support decision for an archived project."
      );
    }

    // Enforce valid lifecycle transitions without overwriting finalized/withdrawn states
    if (application.status === "withdrawn") {
      throw new ConflictError("Cannot record a decision on a withdrawn application.");
    }

    if (
      !REVIEWABLE_STATUSES.includes(
        application.status as (typeof REVIEWABLE_STATUSES)[number]
      )
    ) {
      throw new ConflictError(
        `Application in "${application.status}" status cannot be decided again without resubmission.`
      );
    }

    const now = new Date();
    const reviewerName = caller.name.trim() || "Review Committee";
    const resolvedNotes =
      notes && notes.length > 0
        ? notes
        : `Application ${decision.replace("_", " ")}.`;

    const updatedApplication = await prisma.$transaction(async (tx) => {
      const updateResult = await tx.supportApplication.updateMany({
        where: {
          id: application.id,
          status: { in: [...REVIEWABLE_STATUSES] },
        },
        data: {
          status: decision,
          reviewerNotes: resolvedNotes,
          reviewedBy: reviewerName,
          decisionDate: now,
          updatedAt: now,
        },
      });

      if (updateResult.count === 0) {
        throw new ConflictError(
          "This support application has already been updated or decided concurrently."
        );
      }

      const updated = await tx.supportApplication.findUniqueOrThrow({
        where: { id: application.id },
      });

      if (decision === "approved") {
        await tx.project.update({
          where: { id: application.projectId },
          data: {
            maturity: "active",
          },
        });
      }

      // Notify project owner
      await tx.notification.create({
        data: {
          userId: application.project.ownerId,
          type: "support_decision",
          title: `Community Support Decision: ${decision.replace("_", " ").toUpperCase()}`,
          body: notes
            ? `Your application for "${application.project.name}" was ${decision.replace("_", " ")}: ${notes}`
            : `Your application for "${application.project.name}" was ${decision.replace("_", " ")}.`,
          href: "/dashboard",
        },
      });

      // Audit log
      await tx.auditEvent.create({
        data: {
          actorId: caller.id,
          action: `support_application.${decision}`,
          target: application.id,
          metadata: {
            projectId: application.projectId,
            decision,
            previousStatus: application.status,
            notes: resolvedNotes,
            reviewer: reviewerName,
          },
        },
      });

      return updated;
    });

    return NextResponse.json({
      ...updatedApplication,
      requestedSupport: parseList(updatedApplication.requestedSupport),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
