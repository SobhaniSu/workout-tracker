// The user's time zone. Server code runs in UTC on Vercel, so anything that
// depends on "what time / which day is it for the user" (greeting, today's
// date, week boundaries) must be computed in the zone the browser reports.
// The browser writes it to a cookie (components/timezone-sync.tsx); the
// server reads it with getUserTimeZone() (server/timezone.ts).

export const TZ_COOKIE = "tz";
export const FALLBACK_TIME_ZONE = "UTC";

/**
 * Whether a page may be re-rendered when the browser reports a new zone
 * (first visit, travel). Pages you edit on — the logger, the workout and
 * template editors, the import flow — are never refreshed under you; they
 * pick the zone up on their next request.
 */
export function refreshesOnZoneChange(pathname: string): boolean {
  if (pathname === "/workouts/active") return false;
  if (/^\/workouts\/[^/]+\/edit\/?$/.test(pathname)) return false;
  if (pathname.startsWith("/templates/")) return false;
  return !["/import", "/signin", "/offline"].includes(pathname);
}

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

const DAY_MS = 86_400_000;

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
  // Local midnight under the offset in force at UTC midnight, then corrected
  // for the offset at that guess, plus under the offset of the day before.
  // Normally all three agree. Around a DST change at midnight, the earliest
  // one that falls on the day is its real first instant: the transition
  // where 00:00 is skipped (Santiago, Havana, the Azores), or the first of
  // two 00:00s where clocks go back at 01:00 (Jerusalem 2001).
  const first = midnightAsUtc - offsetMs(midnightAsUtc, timeZone);
  const second = midnightAsUtc - offsetMs(first, timeZone);
  const before = midnightAsUtc - offsetMs(midnightAsUtc - DAY_MS, timeZone);
  const onDay = [...new Set([first, second, before])].filter((instant) => {
    const p = zonedParts(new Date(instant), timeZone);
    return p.year === year && p.month === month && p.day === day;
  });
  return new Date(onDay.length > 0 ? Math.min(...onDay) : first);
}

// ── Calendar days ─────────────────────────────────────────────────────
// A calendar day as one integer (days since 1970-01-01), so "how many days
// between", "the day before" and "the 1st of next month" are plain
// arithmetic — never `± 24 h`, which breaks across DST changes.

/** Month and day may overflow either way (month 13 = January next year). */
export function dayNumber(year: number, month: number, day: number): number {
  return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
}

/** Year, month (1–12), day and weekday (0 = Sunday) of a day number. */
export function calendarOf(day: number): {
  year: number;
  month: number;
  day: number;
  weekday: number;
} {
  const date = new Date(day * DAY_MS);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday: date.getUTCDay(),
  };
}

/** The calendar day an instant falls on in the zone. */
export function zonedDay(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  return dayNumber(p.year, p.month, p.day);
}

/** The instant a calendar day starts in the zone (query bounds, bucket keys). */
export function startOfDay(day: number, timeZone: string): Date {
  const c = calendarOf(day);
  return startOfZonedDay(c.year, c.month, c.day, timeZone);
}

/** "2026-12-15" — the zone's calendar day, for comparing with parsed dates. */
export function zonedDayKey(date: Date, timeZone: string): string {
  const c = calendarOf(zonedDay(date, timeZone));
  return `${c.year}-${String(c.month).padStart(2, "0")}-${String(c.day).padStart(2, "0")}`;
}

const NOON_MS = 12 * 3_600_000;

/**
 * The calendar day a workout belongs to, "YYYY-MM-DD". An imported workout
 * holds a day from the notes, not a moment: the importer stores it as 12:00
 * UTC, so its UTC date is the day in every zone — including UTC+12…+14,
 * where 12:00 UTC is already the next day. A live workout holds the real
 * instant, read in the user's zone.
 */
export function workoutDayKey(
  workout: { date: Date; importBatchId: string | null },
  timeZone: string,
): string {
  const time = workout.date.getTime();
  const noonUtc = ((time % DAY_MS) + DAY_MS) % DAY_MS === NOON_MS;
  return workout.importBatchId !== null && noonUtc
    ? workout.date.toISOString().slice(0, 10)
    : zonedDayKey(workout.date, timeZone);
}

/** Whole calendar days from `from` to `to` in the zone (0 = same day). */
export function calendarDaysBetween(from: Date, to: Date, timeZone: string): number {
  return zonedDay(to, timeZone) - zonedDay(from, timeZone);
}
