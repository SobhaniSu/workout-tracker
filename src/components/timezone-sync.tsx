"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { TZ_COOKIE } from "@/lib/timezone";

// Tells the server the browser's time zone via a cookie (see lib/timezone.ts).
// When the zone is new or changed (first visit, travel), the dashboard is
// re-rendered once so the greeting and date are right immediately. Other
// pages just pick the cookie up on their next request, so an open workout
// is never refreshed under the user.
export function TimeZoneSync() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone) return;
    const current = document.cookie
      .split("; ")
      .find((cookie) => cookie.startsWith(`${TZ_COOKIE}=`))
      ?.slice(TZ_COOKIE.length + 1);
    if (current === zone) return;
    // IANA names (letters, "/", "_", "-", "+", digits) are valid cookie values as-is.
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${TZ_COOKIE}=${zone}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    if (pathname === "/") router.refresh();
  }, [pathname, router]);

  return null;
}
