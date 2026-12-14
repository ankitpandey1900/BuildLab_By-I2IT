import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function resolveDatasourceUrl(): string | undefined {
  // Prefer session-mode DIRECT_URL (:5432) for long-lived server.ts so Prisma
  // avoids ?pgbouncer=true per-query BEGIN / DEALLOCATE ALL / COMMIT round-trips.
  const rawUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!rawUrl) return undefined;

  try {
    const parsed = new URL(rawUrl);
    if (
      (parsed.protocol === "postgres:" || parsed.protocol === "postgresql:") &&
      !parsed.searchParams.has("pgbouncer") &&
      !parsed.searchParams.has("connection_limit")
    ) {
      parsed.searchParams.set("connection_limit", "10");
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

const datasourceUrl = resolveDatasourceUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient(
    datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : undefined
  );

globalForPrisma.prisma = prisma;
