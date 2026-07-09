import { epleyOneRepMax, setVolumeKg } from "@/lib/formulas";
import type {
  AnalyticsSet,
  MeasuredSession,
  SessionInput,
  SessionMetrics,
} from "./types";

/** Warm-ups never count toward metrics — consistent with the PR engine. */
export function computeSessionMetrics(sets: AnalyticsSet[]): SessionMetrics {
  const working = sets.filter((set) => set.type !== "WARMUP");
  let volumeKg = 0;
  let topWeightKg: number | null = null;
  let bestE1rm: number | null = null;
  let topReps = 0;
  let totalReps = 0;

  for (const set of working) {
    volumeKg += setVolumeKg(set.weightKg, set.reps);
    totalReps += set.reps;
    if (set.reps > topReps) topReps = set.reps;
    if (set.weightKg !== null && set.reps > 0) {
      if (topWeightKg === null || set.weightKg > topWeightKg) {
        topWeightKg = set.weightKg;
      }
      const e1rm = epleyOneRepMax(set.weightKg, set.reps);
      if (bestE1rm === null || e1rm > bestE1rm) bestE1rm = e1rm;
    }
  }

  return {
    volumeKg: Math.round(volumeKg * 100) / 100,
    topWeightKg,
    bestE1rm: bestE1rm === null ? null : Math.round(bestE1rm * 100) / 100,
    topReps,
    totalReps,
    workingSets: working.length,
  };
}

export function measureSessions(sessions: SessionInput[]): MeasuredSession[] {
  return sessions.map((session) => ({
    ...session,
    metrics: computeSessionMetrics(session.sets),
  }));
}
