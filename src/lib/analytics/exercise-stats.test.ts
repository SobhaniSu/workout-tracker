import { describe, expect, it } from "vitest";
import { computeLifetimeStats } from "./exercise-stats";
import { measureSessions } from "./session-metrics";
import type { AnalyticsSet } from "./types";

const w = (weightKg: number | null, reps: number): AnalyticsSet => ({
  type: "WORKING",
  weightKg,
  reps,
});

describe("computeLifetimeStats", () => {
  it("returns null with no sessions", () => {
    expect(computeLifetimeStats([])).toBeNull();
  });

  it("computes totals, averages, and bests", () => {
    const sessions = measureSessions([
      { date: new Date(2026, 0, 5), sets: [w(80, 8), w(80, 8)] }, // 1280
      { date: new Date(2026, 0, 12), sets: [w(82.5, 8)] }, // 660
    ]);
    const stats = computeLifetimeStats(sessions)!;
    expect(stats).toMatchObject({
      sessions: 2,
      totalVolumeKg: 1940,
      totalSets: 3,
      totalReps: 24,
      avgRepsPerSet: 8,
      avgWeightKg: 80.8,
      avgSessionVolumeKg: 970,
      heaviestWeightKg: 82.5,
      avgDaysBetweenSessions: 7,
    });
    expect(stats.bestE1rm).toBeCloseTo(104.5, 1);
  });

  it("computes the longest consecutive-week streak", () => {
    // Weeks of 5 Jan, 12 Jan, 19 Jan (run of 3), gap, 9 Feb (run of 1).
    const sessions = measureSessions(
      [new Date(2026, 0, 6), new Date(2026, 0, 14), new Date(2026, 0, 21), new Date(2026, 1, 10)].map(
        (date) => ({ date, sets: [w(60, 10)] }),
      ),
    );
    expect(computeLifetimeStats(sessions)!.longestWeeklyStreak).toBe(3);
  });

  it("ignores warm-ups and handles bodyweight-only history", () => {
    const sessions = measureSessions([
      {
        date: new Date(2026, 0, 5),
        sets: [{ type: "WARMUP", weightKg: 40, reps: 12 }, w(null, 10)],
      },
    ]);
    const stats = computeLifetimeStats(sessions)!;
    expect(stats).toMatchObject({
      totalVolumeKg: 0,
      totalSets: 1,
      totalReps: 10,
      avgWeightKg: null,
      heaviestWeightKg: null,
      bestE1rm: null,
      avgDaysBetweenSessions: null,
    });
  });
});
