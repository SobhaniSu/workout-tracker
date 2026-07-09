// Next 16 proxy (formerly middleware): gates every page and API route behind
// authentication. Uses the edge-safe auth config — no Prisma at the edge.
import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

const { auth } = NextAuth(authConfig);

export default auth((request) => {
  // Local development escape hatch — refuses to engage in production.
  if (
    process.env.AUTH_DISABLED === "1" &&
    process.env.NODE_ENV !== "production"
  ) {
    return;
  }
  if (!request.auth && request.nextUrl.pathname !== "/signin") {
    const signInUrl = new URL("/signin", request.nextUrl);
    return Response.redirect(signInUrl);
  }
});

export const config = {
  // Everything except auth endpoints, the PWA surface (manifest, service
  // worker, icons, offline fallback), and static assets.
  matcher: [
    "/((?!api/auth|_next/static|_next/image|manifest\\.webmanifest|sw\\.js|offline|icons|favicon\\.ico).*)",
  ],
};
