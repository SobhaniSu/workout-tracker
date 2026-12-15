// Week math (Monday-based) and shared date formatting. Single source of
// truth — previously duplicated across the dashboard, history, and streak.

import { calendarDaysBetween, calendarOf, startOfDay, zonedDay, zonedParts } from "./timezone";

/**
 * The Monday of the date's week in the user's zone, as a day number (see
 * lib/timezone.ts). The zone is required: the server runs in UTC and the
 * browser may be elsewhere, so the runtime's own zone is never the right
 * answer. Step weeks on these numbers (± 7), never on instants: a week with
 * a DST change is 167 or 169 hours long.
 */
export function mondayDayOf(date: Date, timeZone: string): number {
  const day = zonedDay(date, timeZone);
  return day - ((calendarOf(day).weekday + 6) % 7);
}

/** The instant the date's week starts (Monday 00:00) in the user's zone. */
export function mondayOf(date: Date, timeZone: string): Date {
  return startOfDay(mondayDayOf(date, timeZone), timeZone);
}

export function mondayMs(date: Date, timeZone: string): number {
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

// Every formatter takes the user's zone and is assembled by hand, not via
// toLocaleDateString: the zone decides the day, and server and browser ICU
// disagree on details ("Sep" vs "Sept", comma placement).

/** "8 Dec" for a day number. */
export function dayMonthLabel(day: number): string {
  const c = calendarOf(day);
  return `${c.day} ${MONTHS[c.month - 1]}`;
}

/** "Dec ’26" for a calendar month (1–12). */
export function monthShortYearLabel(year: number, month: number): string {
  return `${MONTHS[month - 1]} ’${String(year).slice(2)}`;
}

/** "8 Dec" in the user's zone — chart axes and tooltips. */
export function formatDayMonth(date: Date, timeZone: string): string {
  return dayMonthLabel(zonedDay(date, timeZone));
}

/** "Mon 8 Dec 2026" in the user's zone — chart tooltips. */
export function formatWeekdayDate(date: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  return `${WEEKDAYS[p.weekday]} ${p.day} ${MONTHS[p.month - 1]} ${p.year}`;
}

/** "Dec ’26" in the user's zone — monthly chart buckets. */
export function formatMonthShortYear(date: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  return monthShortYearLabel(p.year, p.month);
}

/**
 * "Today", "Yesterday", "Sat 12 Dec", or "Sat 12 Dec 2025" for other years
 * — calendar days in the user's zone. Server-side only (needs the zone).
 */
export function formatDayLabel(iso: string, now: Date, timeZone: string): string {
  const day = zonedParts(new Date(iso), timeZone);
  const today = zonedParts(now, timeZone);
  const ago = calendarDaysBetween(new Date(iso), now, timeZone);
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
