// Week math (Monday-based) and shared date formatting. Single source of
// truth — previously duplicated across the dashboard, history, and streak.

import { startOfZonedDay, zonedParts } from "./timezone";

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Midnight on the Monday of the given date's week — in `timeZone` when
 * given (server code: pass the user's zone, the server itself runs in UTC),
 * otherwise in the runtime's local zone.
 */
export function mondayOf(date: Date, timeZone?: string): Date {
  if (timeZone) {
    const p = zonedParts(date, timeZone);
    const monday = new Date(Date.UTC(p.year, p.month - 1, p.day - ((p.weekday + 6) % 7)));
    return startOfZonedDay(
      monday.getUTCFullYear(),
      monday.getUTCMonth() + 1,
      monday.getUTCDate(),
      timeZone,
    );
  }
  const monday = new Date(date);
  const day = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - day);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

export function mondayMs(date: Date, timeZone?: string): number {
  return mondayOf(date, timeZone).getTime();
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const WEEKDAYS_LONG = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];
export const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * "Wed 8 Jul" — assembled manually, not via toLocaleDateString: server and
 * browser ICU disagree on comma placement, which breaks hydration in client
 * components that render dates.
 */
export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/**
 * "Today", "Yesterday", "Sat 12 Dec", or "Sat 12 Dec 2025" for other years
 * — calendar days in the user's zone. Server-side only (needs the zone).
 */
export function formatDayLabel(iso: string, now: Date, timeZone: string): string {
  const day = zonedParts(new Date(iso), timeZone);
  const today = zonedParts(now, timeZone);
  const dayNumber = (p: { year: number; month: number; day: number }) =>
    Math.round(Date.UTC(p.year, p.month - 1, p.day) / 86_400_000);
  const ago = dayNumber(today) - dayNumber(day);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  const label = `${WEEKDAYS[day.weekday]} ${day.day} ${MONTHS[day.month - 1]}`;
  return day.year === today.year ? label : `${label} ${day.year}`;
}

/** "December 2026" — the calendar month in the user's zone. */
export function formatMonthYear(date: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  return `${MONTHS_LONG[p.month - 1]} ${p.year}`;
}

/** "3 Oct" this year, "Oct 2025" before — when a date only needs placing roughly. */
export function formatCompactDate(date: Date, now: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  return p.year === zonedParts(now, timeZone).year
    ? `${p.day} ${MONTHS[p.month - 1]}`
    : `${MONTHS[p.month - 1]} ${p.year}`;
}

/** { weekday: "Mon", day: 14 } in the user's zone — the timeline's date column. */
export function weekdayAndDay(date: Date, timeZone: string): { weekday: string; day: number } {
  const p = zonedParts(date, timeZone);
  return { weekday: WEEKDAYS[p.weekday], day: p.day };
}

/** "Monday, 14 December" (+ year when not this year), in the user's zone. */
export function formatFullDate(date: Date, now: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  const label = `${WEEKDAYS_LONG[p.weekday]}, ${p.day} ${MONTHS_LONG[p.month - 1]}`;
  return p.year === zonedParts(now, timeZone).year ? label : `${label} ${p.year}`;
}
