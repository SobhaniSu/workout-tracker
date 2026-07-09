// Strength math shared by analytics, PR detection, and recommendations.
// Pure functions with no I/O so they are trivially unit-testable.

/**
 * Estimated one-rep max using the Epley formula: w × (1 + r/30).
 * Accuracy degrades beyond ~10 reps; callers may filter high-rep sets.
 */
export function epleyOneRepMax(weightKg: number, reps: number): number {
  if (weightKg < 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

/** Tonnage of a single set. Bodyweight sets (null weight) count as 0 kg external load. */
export function setVolumeKg(weightKg: number | null, reps: number): number {
  if (!weightKg || weightKg < 0 || reps <= 0) return 0;
  return weightKg * reps;
}

/** Round a weight to the nearest loadable increment (default 2.5 kg plates). */
export function roundToIncrement(weightKg: number, incrementKg = 2.5): number {
  if (incrementKg <= 0) return weightKg;
  return Math.round(weightKg / incrementKg) * incrementKg;
}
