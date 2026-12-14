// Weekly training streak: consecutive calendar weeks (Monday-based) with at
// least one completed workout. The current week counts if it has a workout;
// an empty current week doesn't break a streak that ran through last week.
// Weeks are calendar weeks in `timeZone` when given (see lib/timezone.ts).
import { mondayMs } from "./dates";

export function weeklyStreak(
  workoutDates: Date[],
  now: Date = new Date(),
  timeZone?: string,
): number {
  if (workoutDates.length === 0) return 0;
  const weeks = new Set(workoutDates.map((date) => mondayMs(date, timeZone)));
  // The Monday before a Monday: step 1 ms back into the previous week.
  // (Not "minus 7 days": a week that crosses a DST change is 167 or 169 h.)
  const previous = (monday: number) => mondayMs(new Date(monday - 1), timeZone);
  let cursor = mondayMs(now, timeZone);
  if (!weeks.has(cursor)) cursor = previous(cursor); // current week may still be in progress
  let streak = 0;
  while (weeks.has(cursor)) {
    streak += 1;
    cursor = previous(cursor);
  }
  return streak;
}
