import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }
  const adapter = new PrismaPg({
    connectionString,
    max: optionalInt(process.env.DATABASE_POOL_MAX),
    // The local `prisma dev` database serves one connection at a time, so
    // hand idle connections back straight away (Prisma's recommendation).
    ...(process.env.LOCAL_PRISMA_DEV === "1" && { idleTimeoutMillis: 1 }),
  });
  return new PrismaClient({ adapter });
}

function optionalInt(value: string | undefined): number | undefined {
  const n = Number(value);
  return value && Number.isInteger(n) && n > 0 ? n : undefined;
}

// Reuse one client across hot reloads in development, so we don't open a new
// connection pool every time a file changes.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
