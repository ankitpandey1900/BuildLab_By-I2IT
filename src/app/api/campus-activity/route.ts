import { NextResponse } from "next/server";
import { getCampusActivitySnapshot } from "@/lib/campus-activity";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  const clientIp =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";

  const { searchParams } = new URL(request.url);
  const bypassCache = searchParams.get("refresh") === "1";

  const limitCheck = checkRateLimit(
    `campus-activity:${clientIp}`,
    bypassCache ? 20 : 60,
    60_000
  );
  if (!limitCheck.success) {
    return NextResponse.json(
      { message: "Too many requests. Please slow down." },
      {
        status: 429,
        headers: {
          "Retry-After": String(limitCheck.resetSeconds),
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  }

  try {
    const snapshot = await getCampusActivitySnapshot({ bypassCache });
    return NextResponse.json(snapshot, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Failed to fetch campus activity snapshot:", error);
    return NextResponse.json(
      { message: "Unable to load live campus activity right now." },
      { status: 500 }
    );
  }
}
