import { Project, User } from "@prisma/client";
import { canManagePlatform } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const canManageProject = (user: Pick<User, "id" | "role">, project: Pick<Project, "ownerId">) =>
  user.id === project.ownerId || canManagePlatform(user.role);

export const isProjectOwnerOrAdmin = (
  user: { id: string; role?: string | null },
  project: Pick<Project, "ownerId">
): boolean =>
  user.id === project.ownerId || (user.role ?? "").trim().toLowerCase() === "admin";

/**
 * Explicit permission helper for project lifecycle archive and restore operations.
 * Restricted strictly to the project owner or a platform admin (excluding project maintainers/moderators).
 */
export const canArchiveOrRestoreProject = (
  user: { id: string; role?: string | null },
  project: Pick<Project, "ownerId">
): boolean => isProjectOwnerOrAdmin(user, project);

export const canArchiveProject = canArchiveOrRestoreProject;
export const canRestoreProject = canArchiveOrRestoreProject;

export const parseList = (value: string) => {
  try { const result = JSON.parse(value); return Array.isArray(result) ? result : []; } catch { return []; }
};

export async function resolveTaskMentorId(
  projectId: string,
  ownerId: string,
  requestedMentorId?: string | null
): Promise<{ mentorId: string } | { error: string }> {
  const trimmed = requestedMentorId?.trim() || "";
  if (!trimmed || trimmed === ownerId) {
    return { mentorId: ownerId };
  }
  const member = await prisma.projectMember.findUnique({
    where: {
      projectId_userId: { projectId, userId: trimmed },
    },
    select: { userId: true },
  });
  if (!member) {
    return { error: "Selected mentor must be the project owner or a project member." };
  }
  return { mentorId: trimmed };
}
