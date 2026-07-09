// Week math (Monday-based) and shared date formatting. Single source of
// truth — previously duplicated across the dashboard, history, and streak.

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Midnight on the Monday of the given date's week. */
export function mondayOf(date: Date): Date {
  const monday = new Date(date);
  const day = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - day);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

export function mondayMs(date: Date): number {
  return mondayOf(date).getTime();
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const WEEKDAYS_LONG = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];
const MONTHS_LONG = [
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

/** "Wednesday 8 July" — deterministic for the same hydration reason. */
export function formatLongDate(iso: string): string {
  const date = new Date(iso);
  return `${WEEKDAYS_LONG[date.getDay()]} ${date.getDate()} ${MONTHS_LONG[date.getMonth()]}`;
}
