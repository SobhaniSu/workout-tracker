// Lifetime statistics for one exercise, from completed sessions only.
// Weeks and gaps are calendar weeks and days in the user's zone.
import { mondayDayOf } from "@/lib/dates";
import { zonedDay } from "@/lib/timezone";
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

function longestWeeklyRun(dates: Date[], timeZone: string): number {
  const weeks = [...new Set(dates.map((date) => mondayDayOf(date, timeZone)))].sort(
    (a, b) => a - b,
  );
  let longest = 0;
  let run = 0;
  let previous: number | null = null;
  for (const week of weeks) {
    run = previous !== null && week - previous === 7 ? run + 1 : 1;
    previous = week;
    if (run > longest) longest = run;
  }
  return longest;
}

export function computeLifetimeStats(
  sessions: MeasuredSession[],
  timeZone: string,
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

  // Calendar days between sessions (Mon → Thu = 3), whatever the hour.
  const gaps: number[] = [];
  for (let i = 1; i < sessions.length; i++) {
    gaps.push(zonedDay(sessions[i].date, timeZone) - zonedDay(sessions[i - 1].date, timeZone));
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
    longestWeeklyStreak: longestWeeklyRun(
      sessions.map((s) => s.date),
      timeZone,
    ),
    avgDaysBetweenSessions:
      gaps.length === 0
        ? null
        : Math.round((gaps.reduce((a, b) => a + b, 0) / gaps.length) * 10) / 10,
  };
}
