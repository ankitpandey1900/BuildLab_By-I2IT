import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const { getAdminCallerMock, findManyMock } = vi.hoisted(() => ({
  getAdminCallerMock: vi.fn(),
  findManyMock: vi.fn(),
}));

vi.mock("@/lib/admin-caller", () => ({
  getAdminCaller: getAdminCallerMock,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    verifiedContribution: {
      findMany: findManyMock,
    },
  },
}));

import { GET as exportMetrics } from "@/app/api/admin/metrics/export/route";

describe("B20 GET /api/admin/metrics/export", () => {
  beforeEach(() => {
    getAdminCallerMock.mockReset();
    findManyMock.mockReset();
  });

  it("returns 403 for unauthorized callers", async () => {
    getAdminCallerMock.mockResolvedValueOnce(null);
    const req = new NextRequest("http://localhost:3000/api/admin/metrics/export?format=csv");
    const res = await exportMetrics(req);
    expect(res.status).toBe(403);
  });

  it("validates date ranges and rejects startDate > endDate with 400", async () => {
    getAdminCallerMock.mockResolvedValueOnce({ id: "admin-1", name: "Admin", role: "admin" });
    const req = new NextRequest(
      "http://localhost:3000/api/admin/metrics/export?format=csv&startDate=2026-12-20&endDate=2026-12-01"
    );
    const res = await exportMetrics(req);
    expect(res.status).toBe(400);
  });

  it("excludes seed_demo records and generates RFC-4180 CSV with timestamp", async () => {
    getAdminCallerMock.mockResolvedValueOnce({ id: "admin-1", name: "Admin", role: "admin" });
    findManyMock.mockResolvedValueOnce([
      {
        type: "commit_pushed",
        repo: "i2it/campus-portal",
        externalUrl: "https://github.com/i2it/campus-portal/commit/abc",
        user: {
          id: "s1",
          name: "Aarav Patil",
          prnNumber: "72120001",
          department: "ce",
          academicYear: "BE",
        },
        project: {
          id: "p1",
          repositoryUrl: "https://github.com/i2it/campus-portal",
        },
      },
      {
        type: "pr_merged",
        repo: "i2it/campus-portal",
        externalUrl: "https://github.com/i2it/campus-portal/pull/4",
        user: {
          id: "s1",
          name: "Aarav Patil",
          prnNumber: "72120001",
          department: "ce",
          academicYear: "BE",
        },
        project: {
          id: "p1",
          repositoryUrl: "https://github.com/i2it/campus-portal",
        },
      },
    ]);

    const req = new NextRequest(
      "http://localhost:3000/api/admin/metrics/export?format=csv&department=Computer+Engineering"
    );
    const res = await exportMetrics(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("x-generated-at")).toBeTruthy();

    expect(findManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          source: { not: "seed_demo" },
          verifiedByGitHub: true,
        }),
      })
    );

    const text = await res.text();
    expect(text).toContain("PRN,Student Name,Department,Academic Year,Project URL,Verified Commits,Merged PRs,Assigned Faculty Guide,Generated At");
    expect(text).toContain("72120001,Aarav Patil,Computer Engineering,BE,https://github.com/i2it/campus-portal,1,1,Unassigned");
  });

  it("generates a valid PDF summary with generation timestamp", async () => {
    getAdminCallerMock.mockResolvedValueOnce({ id: "admin-1", name: "Admin", role: "faculty" });
    findManyMock.mockResolvedValueOnce([]);

    const req = new NextRequest("http://localhost:3000/api/admin/metrics/export?format=pdf");
    const res = await exportMetrics(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    const buf = Buffer.from(await res.arrayBuffer());
    expect(buf.toString("utf8", 0, 8)).toBe("%PDF-1.4");
  });
});
