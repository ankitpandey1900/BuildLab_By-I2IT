import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
import { canReviewSupport } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export interface VerifiedSupportReviewer {
  userId: string;
  name: string;
  role: string;
}

/**
 * Verifies the caller's session and checks their live database role
 * against support review permissions.
 *
 * Throws UnauthorizedError (401) if unauthenticated or user record is missing,
 * and ForbiddenError (403) if the user is not an authorized support reviewer.
 */
export async function requireSupportReviewer(): Promise<VerifiedSupportReviewer> {
  const session = await auth.api.getSession({ headers: await headers() });
  const sessionUserId = session?.user?.id;

  if (!sessionUserId) {
    throw new UnauthorizedError("Authentication required.");
  }

  const user = await prisma.user.findUnique({
    where: { id: sessionUserId },
    select: { id: true, name: true, role: true },
  });

  if (!user) {
    throw new UnauthorizedError("Authenticated user record not found.");
  }

  if (!canReviewSupport(user.role)) {
    throw new ForbiddenError("Forbidden. Support reviewer privileges required.");
  }

  return {
    userId: user.id,
    name: user.name,
    role: user.role,
  };
}
