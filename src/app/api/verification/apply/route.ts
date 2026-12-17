import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  BadRequestError,
  ConflictError,
  UnauthorizedError,
  handleApiError,
} from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { assertRateLimitAsync } from "@/lib/rate-limit";

const applySchema = z.object({
  roleType: z.enum(["student", "faculty"]).default("student"),
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(70),
  prnNumber: z.string().trim().max(30).optional(),
  rollNumber: z.string().trim().max(30).optional(),
  employeeCode: z.string().trim().max(30).optional(),
  designation: z.string().trim().max(60).optional(),
  department: z.enum([
    "Computer Engineering",
    "Information Technology",
    "Electronics & Telecommunication",
  ]),
  academicYear: z.string().trim().max(30).optional(),
});

export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const currentUserId = session?.user?.id;
    if (!currentUserId) {
      throw new UnauthorizedError("Authentication required.");
    }

    await assertRateLimitAsync(
      `verification-apply:${currentUserId}`,
      5,
      15 * 60 * 1000,
      "Too many verification submissions. Please wait before retrying."
    );

    const json = await request.json().catch(() => null);
    const parsed = applySchema.safeParse(json);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || "Invalid submission data."
      );
    }

    const {
      roleType,
      fullName,
      prnNumber,
      rollNumber,
      employeeCode,
      designation,
      department,
      academicYear,
    } = parsed.data;

    let identifierCode: string;
    let rollOrDesig: string;
    let yearOrRole: string;

    if (roleType === "faculty") {
      if (!employeeCode || employeeCode.trim().length < 2) {
        throw new BadRequestError("Faculty employee code is required.");
      }
      identifierCode = employeeCode.trim().toUpperCase();
      rollOrDesig = designation?.trim() || "Faculty Mentor";
      yearOrRole = "Faculty / Mentor";
    } else {
      if (!prnNumber || prnNumber.trim().length < 4) {
        throw new BadRequestError("Student PRN is required.");
      }
      if (!rollNumber || rollNumber.trim().length < 1) {
        throw new BadRequestError("College roll number is required.");
      }
      identifierCode = prnNumber.trim().toUpperCase();
      rollOrDesig = rollNumber.trim();
      yearOrRole = academicYear || "Third Year (TE)";
    }

    // Check if PRN / Employee Code is already registered by another user
    const existingPrnUser = await prisma.user.findFirst({
      where: {
        prnNumber: identifierCode,
        id: { not: currentUserId },
      },
      select: { id: true, verificationStatus: true },
    });

    if (existingPrnUser) {
      throw new ConflictError(
        `This ${roleType === "faculty" ? "Employee Code" : "PRN"} is already registered in BuildLab. If this is an error, please contact a community lead.`
      );
    }

    // Update user record
    const updatedUser = await prisma.user.update({
      where: { id: currentUserId },
      data: {
        name: fullName,
        role: roleType === "faculty" ? "faculty" : "student",
        prnNumber: identifierCode,
        rollNumber: rollOrDesig,
        department,
        academicYear: yearOrRole,
        branchYear: `${yearOrRole} · ${department}`,
        verificationStatus: "PENDING_APPROVAL",
        rejectionReason: null,
      },
    });

    // Record audit event
    await prisma.auditEvent
      .create({
        data: {
          actorId: currentUserId,
          action: "VERIFICATION_SUBMITTED",
          target: `user:${currentUserId}`,
          metadata: {
            roleType,
            identifierCode,
            rollOrDesig,
            department,
            yearOrRole,
          },
        },
      })
      .catch((err) => console.error("Audit log failed:", err));

    // Create confirmation notification for applicant
    await prisma.notification
      .create({
        data: {
          userId: currentUserId,
          type: "verification_update",
          title: "Campus Verification Submitted",
          body: `Your details (${identifierCode}, ${department}) were submitted to BuildLab. Once verified by campus admins, your verified badge will be activated.`,
        },
      })
      .catch(() => null);

    // Notify community admins / reviewers
    const admins = await prisma.user.findMany({
      where: {
        role: { in: ["admin", "lead", "faculty", "reviewer"] },
        id: { not: currentUserId },
      },
      select: { id: true },
    });

    if (admins.length > 0) {
      await prisma.notification
        .createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            type: "verification_request",
            title: "New Verification Request",
            body: `${fullName} (${identifierCode}, ${department}) submitted verification details for BuildLab.`,
            href: "/dashboard",
          })),
        })
        .catch(() => null);
    }

    return NextResponse.json({
      success: true,
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        role: updatedUser.role,
        prnNumber: updatedUser.prnNumber,
        rollNumber: updatedUser.rollNumber,
        department: updatedUser.department,
        academicYear: updatedUser.academicYear,
        verificationStatus: updatedUser.verificationStatus,
      },
    });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}
