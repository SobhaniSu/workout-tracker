import { PrismaClient } from "@prisma/client";

// Next.js hot-reloads modules in development, which would otherwise create a
// new PrismaClient (and DB connection pool) on every change.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
