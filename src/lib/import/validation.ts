// Import validation: imported history becomes the foundation of every
// analytic, so implausible values are flagged before they can poison it.
import type { ParsedWorkout } from "./types";

export const MAX_PLAUSIBLE_WEIGHT_KG = 400;
export const MAX_PLAUSIBLE_REPS = 60;

export type ExistingWorkoutSummary = { date: string; name: string };

/** Sanity issues for one parsed workout (beyond what parsing flagged). */
export function validateParsedWorkout(
  workout: ParsedWorkout,
  today: string,
): string[] {
  const issues: string[] = [];
  if (workout.date === null) {
    issues.push(`Couldn’t resolve the date “${workout.rawDate}”`);
  } else {
    if (workout.date > today) issues.push("Date is in the future");
    if (workout.date < "1990-01-01") issues.push("Date looks implausible");
  }
  if (workout.exercises.length === 0) {
    issues.push("No exercises with readable sets");
  }
  for (const exercise of workout.exercises) {
    for (const set of exercise.sets) {
      if (set.weightKg !== null && set.weightKg > MAX_PLAUSIBLE_WEIGHT_KG) {
        issues.push(
          `${exercise.rawName}: ${set.weightKg} kg looks implausible (“${set.raw}”)`,
        );
      }
      if (set.reps > MAX_PLAUSIBLE_REPS) {
        issues.push(
          `${exercise.rawName}: ${set.reps} reps looks implausible (“${set.raw}”)`,
        );
      }
      if (set.reps === 0) {
        issues.push(`${exercise.rawName}: zero reps (“${set.raw}”)`);
      }
    }
  }
  return issues;
}

/**
 * Duplicate detection: a parsed workout whose date already holds a workout
 * in the database is a duplicate (excluded by default, importable by
 * explicit choice). Same-date collisions inside the import are flagged but
 * allowed — two sessions on one day is legitimate.
 */
export function detectDuplicates(
  workouts: ParsedWorkout[],
  existing: ExistingWorkoutSummary[],
): { duplicateIndexes: Set<number>; intraDuplicateIndexes: Set<number> } {
  const existingDates = new Set(existing.map((w) => w.date));
  const duplicateIndexes = new Set<number>();
  const seenDates = new Map<string, number>();
  const intraDuplicateIndexes = new Set<number>();

  workouts.forEach((workout, index) => {
    if (workout.date === null) return;
    if (existingDates.has(workout.date)) duplicateIndexes.add(index);
    const firstSeen = seenDates.get(workout.date);
    if (firstSeen !== undefined) {
      intraDuplicateIndexes.add(index);
    } else {
      seenDates.set(workout.date, index);
    }
  });

  return { duplicateIndexes, intraDuplicateIndexes };
}
