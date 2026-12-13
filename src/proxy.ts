// Next 16 proxy (formerly middleware): an optimistic first gate that
// redirects signed-out visitors to /signin. It is NOT the security
// boundary. Every data access re-verifies the session in getOwnerUser()
// (src/server/services/user.ts). Edge-safe: no Prisma here.
import NextAuth from "next-auth";
import { isAuthBypassed } from "@/lib/auth-mode";
import { authConfig } from "./auth.config";

const { auth } = NextAuth(authConfig);

export default auth((request) => {
  if (isAuthBypassed()) return;
  // Require an actual user, not merely a populated auth object: a broken
  // config can surface as an auth object carrying an error.
  if (!request.auth?.user && request.nextUrl.pathname !== "/signin") {
    return Response.redirect(new URL("/signin", request.nextUrl));
  }
});

export const config = {
  // Everything except auth endpoints, the PWA surface (manifest, service
  // worker, icons, offline fallback), and static assets.
  matcher: [
    "/((?!api/auth|_next/static|_next/image|manifest\\.webmanifest|sw\\.js|offline|icons|favicon\\.ico).*)",
  ],
};
