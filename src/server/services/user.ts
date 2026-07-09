import { prisma } from "@/lib/prisma";

// Single-user app: every service scopes to the seeded owner. When auth
// arrives, this becomes a session lookup and nothing else changes.
export async function getOwnerUser() {
  const user = await prisma.user.findFirst();
  if (!user) {
    throw new Error("No user found — run `npm run db:seed` first.");
  }
  return user;
}
