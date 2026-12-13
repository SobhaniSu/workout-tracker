// Edge-safe Auth.js configuration — imported by the proxy, so nothing here
// may touch Prisma or node-only modules. Deliberately provider-free: the
// proxy only *validates* JWT session cookies; issuing sessions (the email
// provider + token adapter) lives in auth.ts on the node runtime.
import type { NextAuthConfig } from "next-auth";

export const authConfig = {
  providers: [],
  session: {
    strategy: "jwt",
    maxAge: 90 * 24 * 60 * 60, // sign in roughly once a quarter per device
  },
  pages: {
    signIn: "/signin",
    verifyRequest: "/signin?sent=1",
    // Auth.js route errors (e.g. an expired magic link) land on our own page
    // with ?error=<type> instead of Auth.js's unstyled default page.
    error: "/signin",
  },
  callbacks: {
    authorized({ auth }) {
      return Boolean(auth?.user);
    },
  },
  trustHost: true,
} satisfies NextAuthConfig;
