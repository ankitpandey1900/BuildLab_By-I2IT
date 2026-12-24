import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const { getAdminCallerMock, userFindManyMock, userUpdateManyMock, auditCreateMock, transactionMock } =
  vi.hoisted(() => ({
    getAdminCallerMock: vi.fn(),
    userFindManyMock: vi.fn(),
    userUpdateManyMock: vi.fn(),
    auditCreateMock: vi.fn(),
    transactionMock: vi.fn(),
  }));

vi.mock("@/lib/admin-caller", () => ({
  getAdminCaller: getAdminCallerMock,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findMany: userFindManyMock,
    },
    $transaction: transactionMock,
  },
}));

import { POST as reconcileRoster } from "@/app/api/admin/verifications/reconcile/route";

describe("B21 POST /api/admin/verifications/reconcile", () => {
  beforeEach(() => {
    getAdminCallerMock.mockReset();
    userFindManyMock.mockReset();
    userUpdateManyMock.mockReset();
    auditCreateMock.mockReset();
    transactionMock.mockReset();
  });

  it("rejects unauthorized callers with 403", async () => {
    getAdminCallerMock.mockResolvedValueOnce(null);
    const req = new NextRequest("http://localhost:3000/api/admin/verifications/reconcile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csvText: "PRN,Department\n72120001,CE", confirm: false }),
    });
    const res = await reconcileRoster(req);
    expect(res.status).toBe(403);
  });

  it("detects case-insensitive matches, duplicates, unmatched PRNs, and department mismatches without mutating DB in preview mode", async () => {
    getAdminCallerMock.mockResolvedValueOnce({ id: "admin-1", name: "Admin", role: "admin" });
    userFindManyMock.mockResolvedValueOnce([
      {
        id: "u1",
        name: "Aarav Patil",
        email: "aarav@isquareit.edu.in",
        prnNumber: "72120001AB",
        department: "Computer Engineering",
        verificationStatus: "PENDING_APPROVAL",
      },
      {
        id: "u2",
        name: "Sneha Deshmukh",
        email: "sneha@isquareit.edu.in",
        prnNumber: "72120002",
        department: "Information Technology",
        verificationStatus: "PENDING_APPROVAL",
      },
    ]);

    const csvText = [
      "PRN,Name,Department",
      "72120001ab,Aarav Patil,ce",
      "72120001AB,Aarav Patil,ce",
      "72120002,Sneha Deshmukh,Computer Engineering",
      "99999999,Unknown Student,IT",
    ].join("\n");

    const req = new NextRequest("http://localhost:3000/api/admin/verifications/reconcile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csvText, confirm: false }),
    });

    const res = await reconcileRoster(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      confirmed: boolean;
      requiresConfirmation: boolean;
      report: {
        summary: {
          matchedCount: number;
          unmatchedCount: number;
          duplicateCount: number;
          departmentMismatchCount: number;
        };
      };
    };

    expect(body.confirmed).toBe(false);
    expect(body.requiresConfirmation).toBe(true);
    expect(body.report.summary).toEqual({
      totalRows: 4,
      uniqueRows: 3,
      matchedCount: 2,
      unmatchedCount: 1,
      duplicateCount: 1,
      departmentMismatchCount: 1,
    });
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("verifies only explicitly confirmed matched users and records an AuditEvent", async () => {
    getAdminCallerMock.mockResolvedValueOnce({ id: "admin-1", name: "Admin", role: "admin" });
    userFindManyMock.mockResolvedValueOnce([
      {
        id: "u1",
        name: "Aarav Patil",
        email: "aarav@isquareit.edu.in",
        prnNumber: "72120001",
        department: "Computer Engineering",
        verificationStatus: "PENDING_APPROVAL",
      },
    ]);

    userUpdateManyMock.mockResolvedValueOnce({ count: 1 });
    auditCreateMock.mockResolvedValueOnce({ id: "audit-1" });
    transactionMock.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        user: { updateMany: userUpdateManyMock },
        auditEvent: { create: auditCreateMock },
      })
    );

    const req = new NextRequest("http://localhost:3000/api/admin/verifications/reconcile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        csvText: "PRN,Department\n72120001,CE",
        confirm: true,
        selectedUserIds: ["u1", "non-matched-id"],
      }),
    });

    const res = await reconcileRoster(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { confirmed: boolean; confirmedCount: number };
    expect(body.confirmed).toBe(true);
    expect(body.confirmedCount).toBe(1);
    expect(userUpdateManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ["u1"] } },
        data: expect.objectContaining({
          verificationStatus: "VERIFIED",
          verifiedById: "admin-1",
        }),
      })
    );
    expect(auditCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorId: "admin-1",
          action: "ROSTER_RECONCILED",
        }),
      })
    );
  });
});
