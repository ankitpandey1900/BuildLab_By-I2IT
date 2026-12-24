import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminCaller } from "@/lib/admin-caller";
import { canChangeUserRole, canVerifyStudents } from "@/lib/permissions";
import { normalizeDepartment } from "@/lib/departments";
import { BadRequestError, ForbiddenError, handleApiError } from "@/lib/errors";

export const dynamic = "force-dynamic";

interface ExportRow {
  prn: string;
  studentName: string;
  department: string;
  academicYear: string;
  projectUrl: string;
  verifiedCommits: number;
  mergedPrs: number;
  assignedFacultyGuide: string;
}

function parseDateParam(raw: string | null, endOfDay: boolean): Date | undefined {
  if (!raw || !raw.trim()) return undefined;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new BadRequestError(`Invalid date format "${trimmed}". Expected YYYY-MM-DD.`);
  }
  const iso = endOfDay ? `${trimmed}T23:59:59.999Z` : `${trimmed}T00:00:00.000Z`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestError(`Invalid calendar date "${trimmed}".`);
  }
  return parsed;
}

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildRfc4180Csv(rows: ExportRow[], generatedAt: string): string {
  const headers = [
    "PRN",
    "Student Name",
    "Department",
    "Academic Year",
    "Project URL",
    "Verified Commits",
    "Merged PRs",
    "Assigned Faculty Guide",
    "Generated At",
  ];

  const lines: string[] = [headers.map(escapeCsvField).join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.prn,
        row.studentName,
        row.department,
        row.academicYear,
        row.projectUrl,
        row.verifiedCommits,
        row.mergedPrs,
        row.assignedFacultyGuide,
        generatedAt,
      ]
        .map(escapeCsvField)
        .join(",")
    );
  }

  return lines.join("\r\n") + "\r\n";
}

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function buildPrintablePdf(
  rows: ExportRow[],
  generatedAt: string,
  filters: { department: string; startDate?: string; endDate?: string }
): Buffer {
  const lines: string[] = [
    "BuildLab by I2IT - NBA/NAAC Accreditation Contribution Summary",
    `Generated At: ${generatedAt}`,
    `Department Filter: ${filters.department}`,
    `Date Range: ${filters.startDate || "All"} to ${filters.endDate || "Present"}`,
    `Total Records (Excluding seed_demo): ${rows.length}`,
    "--------------------------------------------------------------------------------",
    "PRN | Dept | Year | Commits | PRs | Guide | Project URL",
    "--------------------------------------------------------------------------------",
  ];

  if (rows.length === 0) {
    lines.push("No verified non-demo contributions found for the selected filters.");
  } else {
    for (const row of rows) {
      const line = `${row.prn} | ${row.department} | ${row.academicYear} | ${row.verifiedCommits} | ${row.mergedPrs} | ${row.assignedFacultyGuide} | ${row.projectUrl}`;
      lines.push(line.slice(0, 108));
    }
  }

  // Paginate lines (52 lines per page)
  const linesPerPage = 52;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }

  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  // Reserve 1: Catalog, 2: Pages, 3: Font
  addObj(""); // placeholder 1
  addObj(""); // placeholder 2
  const fontId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>");

  const pageIds: number[] = [];
  for (const pageLines of pages) {
    const streamCommands: string[] = ["BT", "/F1 8.5 Tf", "40 760 Td", "13 TL"];
    pageLines.forEach((line, idx) => {
      if (idx === 0) {
        streamCommands.push(`(${escapePdfText(line)}) Tj`);
      } else {
        streamCommands.push(`T* (${escapePdfText(line)}) Tj`);
      }
    });
    streamCommands.push("ET");
    const streamContent = streamCommands.join("\n");
    const contentId = addObj(
      `<< /Length ${Buffer.byteLength(streamContent, "utf8")} >>\nstream\n${streamContent}\nendstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}

export async function GET(request: NextRequest) {
  try {
    const admin = await getAdminCaller();
    if (!admin || (!canChangeUserRole(admin.role) && !canVerifyStudents(admin.role))) {
      throw new ForbiddenError("Forbidden. Admin or reviewer privileges required.");
    }

    const { searchParams } = new URL(request.url);
    const format = (searchParams.get("format") || "csv").toLowerCase();
    if (format !== "csv" && format !== "pdf") {
      throw new BadRequestError('Invalid format. Supported values are "csv" and "pdf".');
    }

    const startDate = parseDateParam(searchParams.get("startDate"), false);
    const endDate = parseDateParam(searchParams.get("endDate"), true);
    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestError("startDate must be earlier than or equal to endDate.");
    }

    const rawDepartment = searchParams.get("department");
    const normalizedDeptFilter =
      rawDepartment && rawDepartment.trim().toLowerCase() !== "all"
        ? normalizeDepartment(rawDepartment)
        : null;

    const contributions = await prisma.verifiedContribution.findMany({
      where: {
        source: { not: "seed_demo" },
        verifiedByGitHub: true,
        ...(startDate || endDate
          ? {
              createdAt: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {}),
        user: {
          role: "student",
        },
      },
      select: {
        type: true,
        repo: true,
        externalUrl: true,
        user: {
          select: {
            id: true,
            name: true,
            prnNumber: true,
            department: true,
            academicYear: true,
          },
        },
        project: {
          select: {
            id: true,
            repositoryUrl: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const grouped = new Map<string, ExportRow>();

    for (const item of contributions) {
      const userDept = normalizeDepartment(item.user.department) || "Unassigned";
      if (normalizedDeptFilter && userDept !== normalizedDeptFilter) {
        continue;
      }

      const projectUrl =
        item.project?.repositoryUrl ||
        (item.repo ? `https://github.com/${item.repo}` : item.externalUrl || "N/A");
      const key = `${item.user.id}::${projectUrl}`;

      let row = grouped.get(key);
      if (!row) {
        row = {
          prn: item.user.prnNumber || "N/A",
          studentName: item.user.name,
          department: userDept,
          academicYear: item.user.academicYear || "N/A",
          projectUrl,
          verifiedCommits: 0,
          mergedPrs: 0,
          assignedFacultyGuide: "Unassigned",
        };
        grouped.set(key, row);
      }

      if (item.type === "commit_pushed") {
        row.verifiedCommits += 1;
      } else if (item.type === "pr_merged") {
        row.mergedPrs += 1;
      }
    }

    const rows = Array.from(grouped.values()).sort((a, b) =>
      a.department.localeCompare(b.department) || a.prn.localeCompare(b.prn)
    );
    const generatedAt = new Date().toISOString();

    if (format === "pdf") {
      const pdfBuffer = buildPrintablePdf(rows, generatedAt, {
        department: normalizedDeptFilter || "All Departments",
        startDate: searchParams.get("startDate") || undefined,
        endDate: searchParams.get("endDate") || undefined,
      });

      return new NextResponse(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="buildlab-accreditation-export.pdf"',
          "X-Generated-At": generatedAt,
          "Cache-Control": "no-store",
        },
      });
    }

    const csv = buildRfc4180Csv(rows, generatedAt);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="buildlab-accreditation-export.csv"',
        "X-Generated-At": generatedAt,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
