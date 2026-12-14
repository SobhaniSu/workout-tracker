// This-week summary for the Today screen, in the user's time zone.
import { mondayMs } from "./dates";
import { zonedParts } from "./timezone";

/** Index of `date`'s weekday with Monday = 0 … Sunday = 6. */
export function weekdayIndex(date: Date, timeZone: string): number {
  return (zonedParts(date, timeZone).weekday + 6) % 7;
}

/** Monday-first flags: which days of the current week have a workout. */
export function trainedDaysThisWeek(dates: Date[], now: Date, timeZone: string): boolean[] {
  const thisMonday = mondayMs(now, timeZone);
  const days = Array<boolean>(7).fill(false);
  for (const date of dates) {
    if (mondayMs(date, timeZone) === thisMonday) days[weekdayIndex(date, timeZone)] = true;
  }
  return days;
}

/**
 * Workouts in a usual week: the average over the last `weeks` complete
 * weeks, rounded. 0 when there were none (the Today screen then shows the
 * count without "of N").
 */
export function usualPerWeek(dates: Date[], now: Date, timeZone: string, weeks = 8): number {
  const end = mondayMs(now, timeZone);
  let start = end;
  // Step back week by week (DST-safe: some weeks are 167 or 169 hours).
  for (let i = 0; i < weeks; i += 1) start = mondayMs(new Date(start - 1), timeZone);
  const count = dates.filter((date) => date.getTime() >= start && date.getTime() < end).length;
  return Math.round(count / weeks);
}
