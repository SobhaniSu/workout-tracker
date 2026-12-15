"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { refreshesOnZoneChange, TZ_COOKIE } from "@/lib/timezone";

// Tells the server the browser's time zone via a cookie (see lib/timezone.ts).
// When the zone is new or changed (first visit, travel), the page is
// re-rendered once so its days, weeks and labels are right immediately —
// except pages you edit on (refreshesOnZoneChange), which pick the cookie up
// on their next request, so an open workout is never refreshed under you.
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
    // Rewritten on every visit, not only on change: Safari caps cookies set
    // from script at 7 days, so a cookie written once would lapse and the
    // server would fall back to UTC. IANA names (letters, "/", "_", "-",
    // "+", digits) are valid cookie values as-is.
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${TZ_COOKIE}=${zone}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    if (current !== zone && refreshesOnZoneChange(pathname)) router.refresh();
  }, [pathname, router]);

  return null;
}
