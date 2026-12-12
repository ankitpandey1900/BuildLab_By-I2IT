import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { UnauthorizedError, handleApiError } from "@/lib/errors";
import { getInitialChatPayload } from "@/lib/services/chat-query.service";

export const dynamic = "force-dynamic";

async function resolveRequestHeaders(request: Request): Promise<Headers> {
  try {
    return await headers();
  } catch {
    return new Headers(request.headers);
  }
}

export async function GET(request: Request) {
  try {
    const reqHeaders = await resolveRequestHeaders(request);
    const session = await auth.api.getSession({ headers: reqHeaders });

    if (!session?.user?.id) {
      throw new UnauthorizedError("Sign in required.");
    }

    const { searchParams } = new URL(request.url);
    const mentorParam = searchParams.get("mentor")?.trim() || null;

    const data = await getInitialChatPayload(session.user.id, mentorParam, {
      id: session.user.id,
      name: session.user.name,
      image: session.user.image ?? null,
    });

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
