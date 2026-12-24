import { describe, it, expect, vi, beforeEach } from "vitest";
import { Prisma } from "@prisma/client";
import { CANONICAL_DEPARTMENTS, normalizeDepartment } from "@/lib/departments";

const { findManyMock } = vi.hoisted(() => ({
  findManyMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findMany: findManyMock,
    },
  },
}));

import { GET as getTeams } from "@/app/api/teams/route";

describe("B21 Department Taxonomy", () => {
  it("exposes the 3 canonical I2IT departments", () => {
    expect(CANONICAL_DEPARTMENTS).toEqual([
      "Computer Engineering",
      "Information Technology",
      "Electronics & Telecommunication",
    ]);
  });

  it("normalizes aliases, abbreviations, and whitespace", () => {
    expect(normalizeDepartment("  ce  ")).toBe("Computer Engineering");
    expect(normalizeDepartment("Department of Computer Engineering")).toBe("Computer Engineering");
    expect(normalizeDepartment("IT")).toBe("Information Technology");
    expect(normalizeDepartment("e&tc")).toBe("Electronics & Telecommunication");
    expect(normalizeDepartment("Electronics and Telecommunications")).toBe("Electronics & Telecommunication");
    expect(normalizeDepartment("")).toBeNull();
    expect(normalizeDepartment(null)).toBeNull();
  });
});

describe("B19 GET /api/teams", () => {
  beforeEach(() => {
    findManyMock.mockReset();
  });

  it("queries only verified faculty and leads and projects strictly public fields", async () => {
    findManyMock.mockResolvedValueOnce([
      {
        id: "u1",
        name: "Dr. Sonali Patil",
        image: "/Dr-Sonali-Sagar-Patil.webp",
        role: "faculty",
        department: "ce",
        academicYear: null,
        bio: "AI & ML Mentor",
        skills: '["Machine Learning","Python"]',
      },
    ]);

    const res = await getTeams();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { members: Array<Record<string, unknown>> };

    expect(findManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          role: { in: ["faculty", "lead"] },
          verificationStatus: "VERIFIED",
        },
        select: {
          id: true,
          name: true,
          image: true,
          role: true,
          department: true,
          academicYear: true,
          bio: true,
          skills: true,
        },
      })
    );

    expect(body.members).toHaveLength(1);
    expect(body.members[0]).toEqual({
      id: "u1",
      name: "Dr. Sonali Patil",
      image: "/Dr-Sonali-Sagar-Patil.webp",
      role: "faculty",
      department: "Computer Engineering",
      academicYear: null,
      bio: "AI & ML Mentor",
      skills: ["Machine Learning", "Python"],
    });
    expect(body.members[0]).not.toHaveProperty("email");
    expect(body.members[0]).not.toHaveProperty("prnNumber");
  });

  it("handles empty database results safely", async () => {
    findManyMock.mockResolvedValueOnce([]);
    const res = await getTeams();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ members: [] });
  });

  it("returns empty members list when database is missing User.department (P2022)", async () => {
    findManyMock.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Column does not exist", {
        code: "P2022",
        clientVersion: "6.19.3",
        meta: { column: "User.department" },
      })
    );
    const res = await getTeams();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ members: [] });
  });
});
