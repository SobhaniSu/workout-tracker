// Weekly training streak: consecutive calendar weeks (Monday-based) with at
// least one completed workout. The current week counts if it has a workout;
// an empty current week doesn't break a streak that ran through last week.
import { mondayMs, WEEK_MS } from "./dates";

export function weeklyStreak(workoutDates: Date[], now: Date = new Date()): number {
  if (workoutDates.length === 0) return 0;
  const weeks = new Set(workoutDates.map(mondayMs));
  let cursor = mondayMs(now);
  if (!weeks.has(cursor)) cursor -= WEEK_MS; // current week may still be in progress
  let streak = 0;
  while (weeks.has(cursor)) {
    streak += 1;
    cursor -= WEEK_MS;
  }
  return streak;
}
