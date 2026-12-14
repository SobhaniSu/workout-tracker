// Lifetime statistics for one exercise, from completed sessions only.
import { mondayMs, WEEK_MS } from "@/lib/dates";
import type { MeasuredSession } from "./types";

export type LifetimeStats = {
  sessions: number;
  totalVolumeKg: number;
  totalSets: number;
  totalReps: number;
  avgRepsPerSet: number;
  avgWeightKg: number | null;
  avgSessionVolumeKg: number;
  heaviestWeightKg: number | null;
  bestE1rm: number | null;
  /** Longest run of consecutive calendar weeks containing a session. */
  longestWeeklyStreak: number;
  avgDaysBetweenSessions: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function longestWeeklyRun(dates: Date[]): number {
  const weeks = [...new Set(dates.map((date) => mondayMs(date)))].sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  let previous: number | null = null;
  for (const week of weeks) {
    run = previous !== null && week - previous === WEEK_MS ? run + 1 : 1;
    previous = week;
    if (run > longest) longest = run;
  }
  return longest;
}

export function computeLifetimeStats(
  sessions: MeasuredSession[],
): LifetimeStats | null {
  if (sessions.length === 0) return null;

  let totalVolumeKg = 0;
  let totalSets = 0;
  let totalReps = 0;
  let weightedSum = 0;
  let weightedCount = 0;
  let heaviestWeightKg: number | null = null;
  let bestE1rm: number | null = null;

  for (const session of sessions) {
    totalVolumeKg += session.metrics.volumeKg;
    totalSets += session.metrics.workingSets;
    totalReps += session.metrics.totalReps;
    for (const set of session.sets) {
      if (set.type === "WARMUP" || set.weightKg === null) continue;
      weightedSum += set.weightKg;
      weightedCount += 1;
    }
    const { topWeightKg, bestE1rm: sessionBest } = session.metrics;
    if (topWeightKg !== null && (heaviestWeightKg === null || topWeightKg > heaviestWeightKg)) {
      heaviestWeightKg = topWeightKg;
    }
    if (sessionBest !== null && (bestE1rm === null || sessionBest > bestE1rm)) {
      bestE1rm = sessionBest;
    }
  }

  const gaps: number[] = [];
  for (let i = 1; i < sessions.length; i++) {
    gaps.push(
      (sessions[i].date.getTime() - sessions[i - 1].date.getTime()) / DAY_MS,
    );
  }

  return {
    sessions: sessions.length,
    totalVolumeKg: Math.round(totalVolumeKg),
    totalSets,
    totalReps,
    avgRepsPerSet:
      totalSets === 0 ? 0 : Math.round((totalReps / totalSets) * 10) / 10,
    avgWeightKg:
      weightedCount === 0
        ? null
        : Math.round((weightedSum / weightedCount) * 10) / 10,
    avgSessionVolumeKg: Math.round(totalVolumeKg / sessions.length),
    heaviestWeightKg,
    bestE1rm,
    longestWeeklyStreak: longestWeeklyRun(sessions.map((s) => s.date)),
    avgDaysBetweenSessions:
      gaps.length === 0
        ? null
        : Math.round((gaps.reduce((a, b) => a + b, 0) / gaps.length) * 10) / 10,
  };
}
