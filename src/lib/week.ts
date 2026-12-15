// This-week summary for the Today screen, in the user's time zone.
import { mondayDayOf } from "./dates";
import { zonedParts } from "./timezone";

/** Index of `date`'s weekday with Monday = 0 … Sunday = 6. */
export function weekdayIndex(date: Date, timeZone: string): number {
  return (zonedParts(date, timeZone).weekday + 6) % 7;
}

/** Monday-first flags: which days of the current week have a workout. */
export function trainedDaysThisWeek(dates: Date[], now: Date, timeZone: string): boolean[] {
  const thisMonday = mondayDayOf(now, timeZone);
  const days = Array<boolean>(7).fill(false);
  for (const date of dates) {
    if (mondayDayOf(date, timeZone) === thisMonday) days[weekdayIndex(date, timeZone)] = true;
  }
  return days;
}

/**
 * Workouts in a usual week: the average over the last `weeks` complete
 * weeks, rounded. 0 when there were none (the Today screen then shows the
 * count without "of N").
 */
export function usualPerWeek(dates: Date[], now: Date, timeZone: string, weeks = 8): number {
  // Weeks as Monday day numbers (DST-safe: some weeks are 167 or 169 hours).
  const end = mondayDayOf(now, timeZone);
  const start = end - 7 * weeks;
  const count = dates.filter((date) => {
    const monday = mondayDayOf(date, timeZone);
    return monday >= start && monday < end;
  }).length;
  return Math.round(count / weeks);
}
