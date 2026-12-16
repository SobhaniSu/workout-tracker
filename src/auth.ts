// Full Auth.js instance (node runtime): route handlers, server-side auth(),
// sign-in/out actions. The proxy uses auth.config.ts directly — never this
// file (it touches Prisma).
//
// Sessions are JWT cookies. The magic-link flow needs exactly four adapter
// methods (one-time verification tokens + user lookup), so a minimal custom
// adapter provides them against our own schema — no Account/Session tables.
import NextAuth from "next-auth";
import type { Adapter } from "next-auth/adapters";
import Resend from "next-auth/providers/resend";
import { authConfig } from "./auth.config";
import { isAllowedEmail } from "@/lib/allowlist";
import { BRAND } from "@/lib/brand/colors";
import { prisma } from "@/lib/prisma";
import { sendSignInEmail, senderWithName } from "@/lib/sign-in-email";

const minimalAdapter: Adapter = {
  async createVerificationToken(token) {
    await prisma.verificationToken.create({ data: token });
    return token;
  },
  async useVerificationToken({ identifier, token }) {
    try {
      return await prisma.verificationToken.delete({
        where: { identifier_token: { identifier, token } },
      });
    } catch {
      return null; // already used or never existed
    }
  },
  async getUserByEmail(email) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return null;
    return { id: user.id, name: user.name, email: user.email!, emailVerified: null };
  },
  async createUser(user) {
    const email = user.email!.toLowerCase();
    // First sign-in claims the seeded owner row — no data migration needed.
    const owner = await prisma.user.findFirst({ where: { email: null } });
    const row = owner
      ? await prisma.user.update({ where: { id: owner.id }, data: { email } })
      : await prisma.user.create({ data: { name: user.name ?? "Athlete", email } });
    return { id: row.id, name: row.name, email, emailVerified: null };
  },
  async getUser(id) {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user?.email) return null;
    return { id: user.id, name: user.name, email: user.email, emailVerified: null };
  },
  async updateUser(user) {
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id! } });
    return { id: row.id, name: row.name, email: row.email!, emailVerified: null };
  },
  async getUserByAccount() {
    return null; // no OAuth accounts in this configuration
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: minimalAdapter,
  // Themes the few Auth.js pages the app doesn't replace (e.g. the sign-out
  // confirmation at /api/auth/signout): light, with a bronze-ink button.
  theme: {
    colorScheme: "light",
    brandColor: BRAND.bronzeInk,
    buttonText: BRAND.travertine,
  },
  providers: [
    Resend({
      // AUTH_EMAIL_FROM (set in Vercel) wins over the default; a bare address
      // gets the NITOR name, and a blank value falls back (senderWithName).
      from: senderWithName(process.env.AUTH_EMAIL_FROM),
      // Our own email (subject "Sign in to NITOR"), sent the same way.
      sendVerificationRequest: ({ identifier, provider, url }) =>
        sendSignInEmail({
          to: identifier,
          from: senderWithName(provider.from),
          apiKey: provider.apiKey,
          url,
          maxAgeSeconds: provider.maxAge,
        }),
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    signIn({ user }) {
      // Single-user allowlist. Multi-user later: replace with a users-table
      // check — providers, sessions, and pages all stay as they are.
      return isAllowedEmail(user.email, process.env.AUTH_ALLOWED_EMAIL);
    },
  },
});
