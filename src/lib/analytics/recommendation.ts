// Next-session recommendation: classic double progression, stated as
// explicit rules so every suggestion can explain itself. Evaluated top to
// bottom — first match wins:
//   1. reduce   — last session's e1RM crashed ≥7% vs the best of the prior 3
//   2. increase — ≥2 top-weight sets all reached 8+ reps
//   3. add-rep  — top-weight sets at 6–7 reps: earn the next rep first
//   4. repeat   — anything else: consolidate the current load
// Bodyweight work progresses by reps only. The future AI layer can wrap
// this, but the numbers always come from here.
import { roundToIncrement } from "@/lib/formulas";
import { formatWeight } from "@/lib/utils";
import type { MeasuredSession } from "./types";

export type RecommendationAction =
  | "increase"
  | "add-rep"
  | "repeat"
  | "reduce"
  | "maintain";

export type Recommendation = {
  action: RecommendationAction;
  targetWeightKg: number | null;
  targetReps: number;
  reason: string;
};

export const E1RM_CRASH_THRESHOLD = 0.93;
export const INCREASE_MIN_REPS = 8;
export const ADD_REP_MIN_REPS = 6;

export function recommendNextSession(
  sessions: MeasuredSession[],
  options?: { incrementKg?: number },
): Recommendation | null {
  const incrementKg = options?.incrementKg ?? 2.5;
  const last = sessions[sessions.length - 1];
  if (!last) return null;
  const working = last.sets.filter((set) => set.type !== "WARMUP");
  if (working.length === 0) return null;

  const weighted = working.filter((set) => set.weightKg !== null);

  // Bodyweight: progress by reps.
  if (weighted.length === 0) {
    const topReps = last.metrics.topReps;
    const previous = sessions[sessions.length - 2];
    const previousTop = previous?.metrics.topReps ?? 0;
    if (topReps >= previousTop) {
      return {
        action: "add-rep",
        targetWeightKg: null,
        targetReps: topReps + 1,
        reason:
          previousTop === 0
            ? `You hit ${topReps} reps — aim for ${topReps + 1}`
            : `Reps are climbing (${previousTop} → ${topReps}) — aim for ${topReps + 1}`,
      };
    }
    return {
      action: "maintain",
      targetWeightKg: null,
      targetReps: previousTop,
      reason: `Get back to your best of ${previousTop} reps`,
    };
  }

  const topWeight = Math.max(...weighted.map((set) => set.weightKg ?? 0));
  const topSets = weighted.filter((set) => set.weightKg === topWeight);
  const minRepsAtTop = Math.min(...topSets.map((set) => set.reps));

  // 1. e1RM crash → deload ~10%.
  const priorBest = sessions
    .slice(-4, -1)
    .reduce<number | null>(
      (best, session) =>
        session.metrics.bestE1rm !== null &&
        (best === null || session.metrics.bestE1rm > best)
          ? session.metrics.bestE1rm
          : best,
      null,
    );
  if (
    priorBest !== null &&
    last.metrics.bestE1rm !== null &&
    last.metrics.bestE1rm < E1RM_CRASH_THRESHOLD * priorBest
  ) {
    const target = Math.max(
      incrementKg,
      roundToIncrement(topWeight * 0.9, incrementKg),
    );
    return {
      action: "reduce",
      targetWeightKg: target,
      targetReps: INCREASE_MIN_REPS,
      reason: `Estimated 1RM dropped ~${Math.round(
        (1 - last.metrics.bestE1rm / priorBest) * 100,
      )}% last session — rebuild at ${formatWeight(target)} kg`,
    };
  }

  // 2. Every top-weight set at 8+ across ≥2 sets → add weight.
  if (topSets.length >= 2 && minRepsAtTop >= INCREASE_MIN_REPS) {
    const target = roundToIncrement(topWeight + incrementKg, incrementKg);
    return {
      action: "increase",
      targetWeightKg: target,
      targetReps: INCREASE_MIN_REPS,
      reason: `All ${topSets.length} sets at ${formatWeight(topWeight)} kg reached ${minRepsAtTop}+ reps — try ${formatWeight(target)} kg`,
    };
  }

  // 3. Close: earn one more rep at the same load.
  if (minRepsAtTop >= ADD_REP_MIN_REPS) {
    return {
      action: "add-rep",
      targetWeightKg: topWeight,
      targetReps: minRepsAtTop + 1,
      reason: `${formatWeight(topWeight)} kg × ${minRepsAtTop} — push for ${minRepsAtTop + 1} reps before adding weight`,
    };
  }

  // 4. Consolidate.
  return {
    action: "repeat",
    targetWeightKg: topWeight,
    targetReps: minRepsAtTop,
    reason: `Own ${formatWeight(topWeight)} kg × ${minRepsAtTop} before progressing`,
  };
}
