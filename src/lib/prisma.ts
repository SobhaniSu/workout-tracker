import { PrismaClient } from "@prisma/client";
import { withConnectTimeout } from "./db-url";

// Next.js hot-reloads modules in development, which would otherwise create a
// new PrismaClient (and DB connection pool) on every change.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Tolerate Neon's cold starts (see db-url.ts). Without a DATABASE_URL (e.g.
// during a build that never queries), fall back to Prisma's own env lookup.
const url = withConnectTimeout(process.env.DATABASE_URL);

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient(url ? { datasources: { db: { url } } } : undefined);

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
