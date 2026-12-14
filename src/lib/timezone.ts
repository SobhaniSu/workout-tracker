// The user's time zone. Server code runs in UTC on Vercel, so anything that
// depends on "what time / which day is it for the user" (greeting, today's
// date, week boundaries) must be computed in the zone the browser reports.
// The browser writes it to a cookie (components/timezone-sync.tsx); the
// server reads it with getUserTimeZone() (server/timezone.ts).

export const TZ_COOKIE = "tz";
export const FALLBACK_TIME_ZONE = "UTC";

/** A valid IANA zone name, or the fallback for anything else (the cookie is user input). */
export function normalizeTimeZone(value: string | null | undefined): string {
  if (!value || value.length > 64) return FALLBACK_TIME_ZONE;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return FALLBACK_TIME_ZONE;
  }
}

export interface ZonedParts {
  year: number;
  month: number; // 1–12
  day: number;
  hour: number; // 0–23
  minute: number;
  weekday: number; // 0 = Sunday, like Date#getDay
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = partsFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    });
    partsFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Wall-clock date and time of an instant in a zone. */
export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = partsFormatter(timeZone).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const year = get("year");
  const month = get("month");
  const day = get("day");
  return {
    year,
    month,
    day,
    hour: get("hour") % 24,
    minute: get("minute"),
    weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
  };
}

/** How far the zone's wall clock is ahead of UTC at this instant, in ms. */
function offsetMs(instant: number, timeZone: string): number {
  const p = zonedParts(new Date(instant), timeZone);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return wall - Math.floor(instant / 60_000) * 60_000;
}

/** The instant at which a calendar day starts in a zone (month is 1–12). */
export function startOfZonedDay(
  year: number,
  month: number,
  day: number,
  timeZone: string,
): Date {
  const midnightAsUtc = Date.UTC(year, month - 1, day);
  const first = midnightAsUtc - offsetMs(midnightAsUtc, timeZone);
  // Second pass: the offset at the guess can differ across a DST change.
  return new Date(midnightAsUtc - offsetMs(first, timeZone));
}
