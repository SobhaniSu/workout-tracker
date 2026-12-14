// "Next up" on the Today screen: which workout in the user's rotation is due.
//
// Rule: of the workout names repeated in the last four weeks (the regular
// splits), the one trained longest ago is next. With Legs Thu, Push Fri,
// Pull Sat, Shoulder Arms Mon, that is Legs. One-off sessions ("Upper
// body" done once while travelling) never count as part of the rotation.

export const ROTATION_WINDOW_DAYS = 28;
export const MIN_ROTATION_REPEATS = 2;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface RotationWorkout {
  name: string;
  date: Date;
}

/** The latest session of the split that is due, or null without a rotation. */
export function pickNextUp<T extends RotationWorkout>(workouts: T[], now: Date): T | null {
  const since = now.getTime() - ROTATION_WINDOW_DAYS * DAY_MS;
  const splits = new Map<string, { latest: T; count: number }>();
  for (const workout of workouts) {
    // No upper bound: imported workouts are stored at 12:00 UTC on their
    // day, which can be "later" than now on that same day.
    const time = workout.date.getTime();
    if (time < since) continue;
    const key = workout.name.trim().toLowerCase();
    const split = splits.get(key);
    if (!split) {
      splits.set(key, { latest: workout, count: 1 });
    } else {
      split.count += 1;
      if (time > split.latest.date.getTime()) split.latest = workout;
    }
  }
  const regular = [...splits.values()].filter((split) => split.count >= MIN_ROTATION_REPEATS);
  regular.sort(
    (a, b) => a.latest.date.getTime() - b.latest.date.getTime() || b.count - a.count,
  );
  return regular[0]?.latest ?? null;
}
