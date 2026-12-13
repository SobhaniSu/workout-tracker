// Data-access-layer identity check. Every service resolves the acting user
// here, so this is where authorization actually happens. The proxy only
// performs a cheap cookie check in front of it (per the Next.js auth guide,
// the proxy must never be the only line of defense).
//
// Three ways in, and only three:
// 1. A valid Auth.js session whose email matches a User row.
// 2. The local-development bypass (AUTH_DISABLED=1, never in production).
// 3. runAsSystem(), for trusted local scripts (db:check, db:restore) that
//    run outside any HTTP request and therefore can't be reached from one.
import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";
import { auth } from "@/auth";
import { isAuthBypassed } from "@/lib/auth-mode";
import { prisma } from "@/lib/prisma";

export class UnauthorizedError extends Error {
  constructor() {
    super("Not signed in.");
    this.name = "UnauthorizedError";
  }
}

const systemContext = new AsyncLocalStorage<true>();

/** Run trusted local maintenance code as the owner, without a web session. */
export function runAsSystem<T>(fn: () => Promise<T>): Promise<T> {
  return systemContext.run(true, fn);
}

async function firstUser() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
  if (!user) {
    throw new Error("No user found — run `npm run db:seed` first.");
  }
  return user;
}

/** Memoized per request render, so many service calls cost one lookup. */
export const getOwnerUser = cache(async () => {
  if (systemContext.getStore() === true || isAuthBypassed()) {
    return firstUser();
  }
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (!email) throw new UnauthorizedError();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new UnauthorizedError();
  return user;
});
