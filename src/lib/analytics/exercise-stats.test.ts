import { describe, expect, it } from "vitest";
import { computeLifetimeStats } from "./exercise-stats";
import { measureSessions } from "./session-metrics";
import type { AnalyticsSet } from "./types";

const UTC = "UTC";
/** Noon UTC on a calendar day — the same day in every zone from UTC−11 to UTC+11. */
const day = (month: number, date: number) => new Date(Date.UTC(2026, month - 1, date, 12));

const w = (weightKg: number | null, reps: number): AnalyticsSet => ({
  type: "WORKING",
  weightKg,
  reps,
});

describe("computeLifetimeStats", () => {
  it("returns null with no sessions", () => {
    expect(computeLifetimeStats([], UTC)).toBeNull();
  });

  it("computes totals, averages, and bests", () => {
    const sessions = measureSessions([
      { date: day(1, 5), sets: [w(80, 8), w(80, 8)] }, // 1280
      { date: day(1, 12), sets: [w(82.5, 8)] }, // 660
    ]);
    const stats = computeLifetimeStats(sessions, UTC)!;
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
      [day(1, 6), day(1, 14), day(1, 21), day(2, 10)].map((date) => ({
        date,
        sets: [w(60, 10)],
      })),
    );
    expect(computeLifetimeStats(sessions, UTC)!.longestWeeklyStreak).toBe(3);
  });

  it("ignores warm-ups and handles bodyweight-only history", () => {
    const sessions = measureSessions([
      {
        date: day(1, 5),
        sets: [{ type: "WARMUP", weightKg: 40, reps: 12 }, w(null, 10)],
      },
    ]);
    const stats = computeLifetimeStats(sessions, UTC)!;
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

  it("counts weeks in the user's zone, across DST", () => {
    const at = (iso: string) => ({ date: new Date(iso), sets: [w(60, 10)] });
    // Madrid, 19:00 each Tuesday; the week of 23 Mar is 167 hours long.
    const madrid = measureSessions([
      at("2026-03-17T18:00:00Z"),
      at("2026-03-24T18:00:00Z"),
      at("2026-03-31T17:00:00Z"),
    ]);
    expect(computeLifetimeStats(madrid, "Europe/Madrid")!.longestWeeklyStreak).toBe(3);

    // Sun 20:00 then Mon 07:30 in Shanghai: two weeks there, one Sunday in UTC.
    const shanghai = measureSessions([at("2026-12-13T12:00:00Z"), at("2026-12-13T23:30:00Z")]);
    expect(computeLifetimeStats(shanghai, "Asia/Shanghai")!.longestWeeklyStreak).toBe(2);
    expect(computeLifetimeStats(shanghai, UTC)!.longestWeeklyStreak).toBe(1);
  });

  it("measures gaps in calendar days, whatever the hour", () => {
    // Mon 07:30 → Thu 20:00 in Shanghai: 3 days apart (3.5 × 24 h).
    const sessions = measureSessions([
      { date: new Date("2026-12-13T23:30:00Z"), sets: [w(60, 10)] },
      { date: new Date("2026-12-17T12:00:00Z"), sets: [w(60, 10)] },
    ]);
    expect(computeLifetimeStats(sessions, "Asia/Shanghai")!.avgDaysBetweenSessions).toBe(3);
  });
});
