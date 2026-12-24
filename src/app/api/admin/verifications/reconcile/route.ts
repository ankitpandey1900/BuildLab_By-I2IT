import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAdminCaller } from "@/lib/admin-caller";
import { canVerifyStudents } from "@/lib/permissions";
import { normalizeDepartment } from "@/lib/departments";
import { BadRequestError, ForbiddenError, handleApiError } from "@/lib/errors";

export const dynamic = "force-dynamic";

const ReconcilePayloadSchema = z.object({
  csvText: z.string().min(1, "CSV content is required.").max(2_000_000, "CSV payload exceeds 2MB limit."),
  confirm: z.boolean().optional().default(false),
  selectedUserIds: z.array(z.string().min(1)).optional().default([]),
});

interface ParsedCsvRow {
  rowNumber: number;
  prn: string;
  name: string | null;
  department: string | null;
  academicYear: string | null;
}

export interface ReconcileMatchedItem {
  rowNumber: number;
  prn: string;
  userId: string;
  userName: string;
  userEmail: string;
  userDepartment: string | null;
  csvDepartment: string | null;
  departmentMismatch: boolean;
  currentStatus: string;
}

export interface ReconcileDuplicateItem {
  rowNumber: number;
  prn: string;
  firstSeenRow: number;
}

export interface ReconcileUnmatchedItem {
  rowNumber: number;
  prn: string;
  name: string | null;
  department: string | null;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseRegistrarCsv(csvText: string): ParsedCsvRow[] {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    throw new BadRequestError("CSV must contain a header row and at least one student record.");
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const prnIdx = headers.findIndex((h) => h === "prn" || h === "prnnumber" || h === "prnno");
  if (prnIdx === -1) {
    throw new BadRequestError('CSV header must include a "PRN" column.');
  }

  const nameIdx = headers.findIndex((h) => h === "name" || h === "studentname" || h === "fullname");
  const deptIdx = headers.findIndex((h) => h === "department" || h === "dept" || h === "branch");
  const yearIdx = headers.findIndex((h) => h === "academicyear" || h === "year" || h === "batch");

  const rows: ParsedCsvRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const prn = (cols[prnIdx] || "").trim();
    if (!prn) continue;

    rows.push({
      rowNumber: i + 1,
      prn,
      name: nameIdx >= 0 ? cols[nameIdx]?.trim() || null : null,
      department: deptIdx >= 0 ? normalizeDepartment(cols[deptIdx]) : null,
      academicYear: yearIdx >= 0 ? cols[yearIdx]?.trim() || null : null,
    });
  }

  if (rows.length === 0) {
    throw new BadRequestError("No valid PRN rows found in the uploaded CSV.");
  }

  return rows;
}

async function extractRequestBody(request: NextRequest) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new BadRequestError("A CSV file is required.");
    }
    const csvText = await file.text();
    const confirm = formData.get("confirm") === "true";
    const rawSelected = formData.get("selectedUserIds");
    let selectedUserIds: string[] = [];
    if (typeof rawSelected === "string" && rawSelected.trim()) {
      selectedUserIds = JSON.parse(rawSelected) as string[];
    }
    return ReconcilePayloadSchema.parse({ csvText, confirm, selectedUserIds });
  }

  const json: unknown = await request.json();
  const parsed = ReconcilePayloadSchema.safeParse(json);
  if (!parsed.success) {
    throw new BadRequestError("Invalid reconciliation request payload.", parsed.error.flatten());
  }
  return parsed.data;
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getAdminCaller();
    if (!admin || !canVerifyStudents(admin.role)) {
      throw new ForbiddenError("Forbidden. Admin or reviewer privileges required.");
    }

    const { csvText, confirm, selectedUserIds } = await extractRequestBody(request);
    const parsedRows = parseRegistrarCsv(csvText);

    const seenPrns = new Map<string, number>();
    const duplicates: ReconcileDuplicateItem[] = [];
    const uniqueRows: ParsedCsvRow[] = [];

    for (const row of parsedRows) {
      const normalizedPrn = row.prn.toUpperCase();
      const firstSeenRow = seenPrns.get(normalizedPrn);
      if (firstSeenRow !== undefined) {
        duplicates.push({
          rowNumber: row.rowNumber,
          prn: row.prn,
          firstSeenRow,
        });
        continue;
      }
      seenPrns.set(normalizedPrn, row.rowNumber);
      uniqueRows.push(row);
    }

    const dbUsers = await prisma.user.findMany({
      where: {
        prnNumber: { not: null },
      },
      select: {
        id: true,
        name: true,
        email: true,
        prnNumber: true,
        department: true,
        verificationStatus: true,
      },
    });

    const userByPrn = new Map<string, (typeof dbUsers)[number]>();
    for (const user of dbUsers) {
      if (user.prnNumber) {
        userByPrn.set(user.prnNumber.trim().toUpperCase(), user);
      }
    }

    const matched: ReconcileMatchedItem[] = [];
    const unmatched: ReconcileUnmatchedItem[] = [];

    for (const row of uniqueRows) {
      const user = userByPrn.get(row.prn.toUpperCase());
      if (!user) {
        unmatched.push({
          rowNumber: row.rowNumber,
          prn: row.prn,
          name: row.name,
          department: row.department,
        });
        continue;
      }

      const userDept = normalizeDepartment(user.department);
      const csvDept = row.department;
      const departmentMismatch = Boolean(userDept && csvDept && userDept !== csvDept);

      matched.push({
        rowNumber: row.rowNumber,
        prn: row.prn,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userDepartment: userDept,
        csvDepartment: csvDept,
        departmentMismatch,
        currentStatus: user.verificationStatus,
      });
    }

    const departmentMismatches = matched.filter((item) => item.departmentMismatch);

    const report = {
      summary: {
        totalRows: parsedRows.length,
        uniqueRows: uniqueRows.length,
        matchedCount: matched.length,
        unmatchedCount: unmatched.length,
        duplicateCount: duplicates.length,
        departmentMismatchCount: departmentMismatches.length,
      },
      matched,
      unmatched,
      duplicates,
      departmentMismatches,
    };

    if (!confirm) {
      return NextResponse.json(
        {
          confirmed: false,
          requiresConfirmation: true,
          report,
        },
        { status: 200 }
      );
    }

    const matchedUserIds = new Set(matched.map((item) => item.userId));
    const confirmedUserIds = Array.from(new Set(selectedUserIds)).filter((id) =>
      matchedUserIds.has(id)
    );

    if (confirmedUserIds.length === 0) {
      throw new BadRequestError(
        "Manual confirmation requires at least one matched student ID in selectedUserIds."
      );
    }

    const now = new Date();
    const updateResult = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: {
          id: { in: confirmedUserIds },
        },
        data: {
          verificationStatus: "VERIFIED",
          verifiedAt: now,
          verifiedById: admin.id,
          rejectionReason: null,
        },
      });

      await tx.auditEvent.create({
        data: {
          actorId: admin.id,
          action: "ROSTER_RECONCILED",
          target: "user_verification_roster",
          metadata: {
            totalRows: parsedRows.length,
            matchedCount: matched.length,
            unmatchedCount: unmatched.length,
            duplicateCount: duplicates.length,
            departmentMismatchCount: departmentMismatches.length,
            confirmedCount: updated.count,
            confirmedUserIds,
          },
        },
      });

      return updated;
    });

    return NextResponse.json(
      {
        confirmed: true,
        confirmedCount: updateResult.count,
        report,
      },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
