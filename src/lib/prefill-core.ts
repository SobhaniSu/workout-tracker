// Pure prefill logic. Planning is a two-stage pipeline:
//   1. mirror last session's structure (buildPlannedSets / the cascade)
//   2. let the recommendation engine transform the values
//      (applyRecommendationToPlan)
// No I/O: services fetch history, these functions decide values.
import type { Recommendation } from "@/lib/analytics/recommendation";
import type { SetType } from "@prisma/client";

export type PrefillSet = {
  type: SetType;
  weightKg: number | null;
  reps: number;
};

export const DEFAULT_REPS = 8;
export const DEFAULT_PLANNED_SETS = 3;

/**
 * Values for one planned set, by priority:
 * 1. same set position in the exercise's previous session
 * 2. previous set in the current workout
 * 3. most recent working set ever for this exercise
 * 4. empty default
 */
export function resolveSetPrefill(input: {
  setIndex: number;
  lastSessionSets: PrefillSet[];
  currentSets: PrefillSet[];
  lastWorkingSet: PrefillSet | null;
}): { weightKg: number | null; reps: number; type: SetType } {
  const samePosition = input.lastSessionSets[input.setIndex];
  if (samePosition) {
    return {
      weightKg: samePosition.weightKg,
      reps: samePosition.reps,
      type: samePosition.type,
    };
  }

  const previous = input.currentSets[input.currentSets.length - 1];
  if (previous) {
    return { weightKg: previous.weightKg, reps: previous.reps, type: "WORKING" };
  }

  if (input.lastWorkingSet) {
    return {
      weightKg: input.lastWorkingSet.weightKg,
      reps: input.lastWorkingSet.reps,
      type: "WORKING",
    };
  }

  return { weightKg: null, reps: DEFAULT_REPS, type: "WORKING" };
}

/**
 * Stage 2: apply a recommendation to a structural plan. Deliberately
 * surgical so the result stays predictable:
 * - sets at the plan's top weight become the recommended target
 * - back-off sets (lighter working sets) keep their own progression
 * - warm-ups are never touched
 * - bodyweight plans move their top-rep sets to the target reps
 */
export function applyRecommendationToPlan(
  plannedSets: PrefillSet[],
  recommendation: Recommendation | null,
): PrefillSet[] {
  if (!recommendation || recommendation.targetReps <= 0) return plannedSets;
  const working = plannedSets.filter((set) => set.type !== "WARMUP");
  if (working.length === 0) return plannedSets;

  if (recommendation.targetWeightKg === null) {
    const topReps = Math.max(...working.map((set) => set.reps));
    return plannedSets.map((set) =>
      set.type !== "WARMUP" && set.reps === topReps && set.weightKg === null
        ? { ...set, reps: recommendation.targetReps }
        : set,
    );
  }

  const topWeight = Math.max(...working.map((set) => set.weightKg ?? 0));
  return plannedSets.map((set) => {
    if (set.type === "WARMUP") return set;
    if ((set.weightKg ?? 0) === topWeight) {
      return {
        ...set,
        weightKg: recommendation.targetWeightKg,
        reps: recommendation.targetReps,
      };
    }
    return set;
  });
}

/**
 * The full planned-set list for an exercise entering a workout: mirror the
 * previous session set-for-set (including warm-ups); without history, fall
 * back to a sensible default plan.
 */
export function buildPlannedSets(input: {
  lastSessionSets: PrefillSet[];
  lastWorkingSet: PrefillSet | null;
}): PrefillSet[] {
  if (input.lastSessionSets.length > 0) {
    return input.lastSessionSets.map((set) => ({ ...set }));
  }
  const base = resolveSetPrefill({
    setIndex: 0,
    lastSessionSets: [],
    currentSets: [],
    lastWorkingSet: input.lastWorkingSet,
  });
  return Array.from({ length: DEFAULT_PLANNED_SETS }, () => ({
    type: "WORKING" as SetType,
    weightKg: base.weightKg,
    reps: base.reps,
  }));
}
