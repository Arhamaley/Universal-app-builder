import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { isPostgresConfigured } from "./config";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

/**
 * Returns the shared PrismaClient instance configured for Prisma 7 + PostgreSQL adapter.
 * Throws if DATABASE_URL has not been configured yet.
 */
export function getPrismaClient(): PrismaClient {
  if (!isPostgresConfigured()) {
    throw new Error("PostgreSQL DATABASE_URL is not configured.");
  }

  if (!globalForPrisma.prisma) {
    const adapter = new PrismaPg({
      connectionString: process.env.DATABASE_URL!,
    });
    globalForPrisma.prisma = new PrismaClient({ adapter });
  }

  return globalForPrisma.prisma;
}
