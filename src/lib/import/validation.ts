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

/** Same date, name, exercises and sets — the same session written twice. */
function sessionSignature(workout: ParsedWorkout): string {
  const text = (value: string | null) => (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return JSON.stringify([
    workout.date,
    text(workout.name),
    workout.exercises.map((exercise) => [
      text(exercise.rawName),
      exercise.sets.map((set) => [set.type, set.weightKg, set.reps]),
    ]),
  ]);
}

/**
 * Duplicate detection: a parsed workout whose date already holds a workout
 * in the database is a duplicate (excluded by default, importable by
 * explicit choice). Same-date collisions inside the import are flagged but
 * allowed — two sessions on one day is legitimate — unless the later one is
 * an exact copy of an earlier one (the same chunk pasted twice): copies are
 * duplicates too.
 */
export function detectDuplicates(
  workouts: ParsedWorkout[],
  existing: ExistingWorkoutSummary[],
): {
  duplicateIndexes: Set<number>;
  intraDuplicateIndexes: Set<number>;
  copyIndexes: Set<number>;
} {
  const existingDates = new Set(existing.map((w) => w.date));
  const duplicateIndexes = new Set<number>();
  const seenDates = new Set<string>();
  const seenSessions = new Set<string>();
  const intraDuplicateIndexes = new Set<number>();
  const copyIndexes = new Set<number>();

  workouts.forEach((workout, index) => {
    if (workout.date === null) return;
    if (existingDates.has(workout.date)) duplicateIndexes.add(index);
    if (seenDates.has(workout.date)) intraDuplicateIndexes.add(index);
    seenDates.add(workout.date);
    const signature = sessionSignature(workout);
    if (seenSessions.has(signature)) copyIndexes.add(index);
    seenSessions.add(signature);
  });

  return { duplicateIndexes, intraDuplicateIndexes, copyIndexes };
}
