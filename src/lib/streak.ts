// Weekly training streak: consecutive calendar weeks (Monday-based) with at
// least one completed workout. The current week counts if it has a workout;
// an empty current week doesn't break a streak that ran through last week.
// Weeks are calendar weeks in the user's zone (see lib/timezone.ts).
import { mondayDayOf } from "./dates";

export function weeklyStreak(workoutDates: Date[], now: Date, timeZone: string): number {
  if (workoutDates.length === 0) return 0;
  // Weeks as Monday day numbers: the week before is simply 7 days earlier,
  // whatever DST did to its length in hours.
  const weeks = new Set(workoutDates.map((date) => mondayDayOf(date, timeZone)));
  let cursor = mondayDayOf(now, timeZone);
  if (!weeks.has(cursor)) cursor -= 7; // current week may still be in progress
  let streak = 0;
  while (weeks.has(cursor)) {
    streak += 1;
    cursor -= 7;
  }
  return streak;
}
