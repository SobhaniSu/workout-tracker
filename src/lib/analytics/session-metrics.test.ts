import { describe, expect, it } from "vitest";
import { computeSessionMetrics } from "./session-metrics";
import type { AnalyticsSet } from "./types";

const w = (weightKg: number | null, reps: number): AnalyticsSet => ({
  type: "WORKING",
  weightKg,
  reps,
});

describe("computeSessionMetrics", () => {
  it("excludes warm-ups from every metric", () => {
    const metrics = computeSessionMetrics([
      { type: "WARMUP", weightKg: 200, reps: 20 },
      w(80, 8),
    ]);
    expect(metrics).toMatchObject({
      volumeKg: 640,
      topWeightKg: 80,
      topReps: 8,
      totalReps: 8,
      workingSets: 1,
    });
  });

  it("picks the best e1RM across sets, not the heaviest set's", () => {
    // 80×8 → 101.33 beats 90×3 → 99, while top weight is still 90.
    const metrics = computeSessionMetrics([w(90, 3), w(80, 8)]);
    expect(metrics.topWeightKg).toBe(90);
    expect(metrics.bestE1rm).toBeCloseTo(101.33, 2);
  });

  it("handles bodyweight-only sessions", () => {
    const metrics = computeSessionMetrics([w(null, 12), w(null, 10)]);
    expect(metrics).toMatchObject({
      volumeKg: 0,
      topWeightKg: null,
      bestE1rm: null,
      topReps: 12,
      totalReps: 22,
      workingSets: 2,
    });
  });

  it("counts drop sets as working sets", () => {
    const metrics = computeSessionMetrics([
      w(80, 8),
      { type: "DROPSET", weightKg: 60, reps: 12 },
    ]);
    expect(metrics.workingSets).toBe(2);
    expect(metrics.volumeKg).toBe(1360);
  });
});
