import { describe, expect, it } from "vitest";
import { detectExerciseProgress } from "./progress";
import { measureSessions } from "./session-metrics";
import type { AnalyticsSet } from "./types";

const UTC = "UTC";
const NOW = new Date("2026-07-08T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

const w = (weightKg: number | null, reps: number): AnalyticsSet => ({
  type: "WORKING",
  weightKg,
  reps,
});

const weighted = (days: number, weightKg: number, reps = 8) => ({
  date: daysAgo(days),
  sets: [w(weightKg, reps)],
});

const types = (sessions: Parameters<typeof measureSessions>[0]) =>
  detectExerciseProgress(measureSessions(sessions), NOW, UTC).map((i) => i.type);

describe("detectExerciseProgress", () => {
  it("returns nothing for an empty history", () => {
    expect(types([])).toEqual([]);
  });

  it("flags inactivity after 14 days", () => {
    expect(types([weighted(20, 80)])).toContain("inactive");
    expect(types([weighted(5, 80)])).not.toContain("inactive");
  });

  it("detects improvement window over window", () => {
    // Previous window best: 80×8 → 101.3. Recent: 85×8 → 107.7 (+6.3%).
    const insights = detectExerciseProgress(
      measureSessions([weighted(35, 80), weighted(7, 85)]),
      NOW,
      UTC,
    );
    const improving = insights.find((i) => i.type === "improving");
    expect(improving).toBeDefined();
    expect(improving!.tone).toBe("positive");
    expect(improving!.message).toContain("6.3%");
  });

  it("detects decline symmetrically", () => {
    expect(types([weighted(35, 85), weighted(7, 80)])).toContain("declining");
  });

  it("calls a plateau only with enough sessions and no movement", () => {
    const flat = [weighted(40, 80), weighted(33, 80), weighted(12, 80), weighted(5, 80)];
    expect(types(flat)).toContain("plateau");
    // Only two sessions — not enough evidence for a plateau.
    expect(types([weighted(35, 80), weighted(7, 80)])).not.toContain("plateau");
  });

  it("stays silent on trends without a previous window", () => {
    const t = types([weighted(10, 80), weighted(3, 85)]);
    expect(t).not.toContain("improving");
    expect(t).not.toContain("plateau");
  });

  it("uses top reps as the signal for bodyweight exercises", () => {
    const insights = detectExerciseProgress(
      measureSessions([
        { date: daysAgo(35), sets: [w(null, 8)] },
        { date: daysAgo(7), sets: [w(null, 10)] },
      ]),
      NOW,
      UTC,
    );
    const improving = insights.find((i) => i.type === "improving");
    expect(improving).toBeDefined();
    expect(improving!.detail).toContain("top reps");
  });

  it("flags a volume spike against the trailing average", () => {
    const sessions = [
      weighted(24, 80), // 640 kg
      weighted(17, 80),
      weighted(10, 80),
      { date: daysAgo(3), sets: [w(80, 8), w(80, 8), w(80, 8)] }, // 1920 kg
    ];
    expect(types(sessions)).toContain("volume-spike");
  });

  it("flags a volume drop", () => {
    const sessions = [
      { date: daysAgo(24), sets: [w(80, 8), w(80, 8)] },
      { date: daysAgo(17), sets: [w(80, 8), w(80, 8)] },
      { date: daysAgo(10), sets: [w(80, 8), w(80, 8)] },
      { date: daysAgo(3), sets: [w(80, 4)] }, // 320 vs 1280 avg
    ];
    expect(types(sessions)).toContain("volume-drop");
  });

  it("counts inactivity in calendar days in the user's zone", () => {
    // Last: Mon 22 Jun 22:00 in Shanghai. Now: Mon 6 Jul 08:00 — 14 calendar
    // days, though only 13 days and 10 hours have passed.
    const last = { date: new Date("2026-06-22T14:00:00Z"), sets: [w(80, 8)] };
    const now = new Date("2026-07-06T00:00:00Z");
    const insights = detectExerciseProgress(measureSessions([last]), now, "Asia/Shanghai");
    const inactive = insights.find((i) => i.type === "inactive");
    expect(inactive?.message).toBe("Not trained in 14 days");
    expect(inactive?.detail).toBe("Last session 22 Jun");
  });

  it("names the last session's day in the user's zone", () => {
    const last = { date: new Date("2026-06-01T23:30:00Z"), sets: [w(80, 8)] }; // 2 Jun, 07:30 in Shanghai
    const insights = detectExerciseProgress(measureSessions([last]), NOW, "Asia/Shanghai");
    expect(insights.find((i) => i.type === "inactive")?.detail).toBe("Last session 2 Jun");
  });
});
