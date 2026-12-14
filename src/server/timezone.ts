import { cookies } from "next/headers";
import { normalizeTimeZone, TZ_COOKIE } from "@/lib/timezone";

/**
 * The user's time zone, as last reported by their browser. Request-scoped
 * (reads a cookie), so call it from pages and actions — never from services
 * that CLI scripts also run; pass the zone into those instead.
 */
export async function getUserTimeZone(): Promise<string> {
  const store = await cookies();
  return normalizeTimeZone(store.get(TZ_COOKIE)?.value);
}
