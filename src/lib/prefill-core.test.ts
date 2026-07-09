import { describe, expect, it } from "vitest";
import type { Recommendation } from "@/lib/analytics/recommendation";
import {
  applyRecommendationToPlan,
  buildPlannedSets,
  DEFAULT_PLANNED_SETS,
  DEFAULT_REPS,
  resolveSetPrefill,
  type PrefillSet,
} from "./prefill-core";

const w = (weightKg: number | null, reps: number): PrefillSet => ({
  type: "WORKING",
  weightKg,
  reps,
});

describe("resolveSetPrefill", () => {
  const lastSession = [w(70, 10), w(70, 10), w(70, 9)];

  it("prefers the same set position from the previous session", () => {
    expect(
      resolveSetPrefill({
        setIndex: 2,
        lastSessionSets: lastSession,
        currentSets: [w(72.5, 8)],
        lastWorkingSet: w(60, 12),
      }),
    ).toMatchObject({ weightKg: 70, reps: 9 });
  });

  it("falls back to the previous set in the current workout", () => {
    expect(
      resolveSetPrefill({
        setIndex: 3,
        lastSessionSets: lastSession,
        currentSets: [w(70, 10), w(72.5, 8)],
        lastWorkingSet: w(60, 12),
      }),
    ).toMatchObject({ weightKg: 72.5, reps: 8 });
  });

  it("falls back to the most recent working set ever", () => {
    expect(
      resolveSetPrefill({
        setIndex: 0,
        lastSessionSets: [],
        currentSets: [],
        lastWorkingSet: w(60, 12),
      }),
    ).toMatchObject({ weightKg: 60, reps: 12 });
  });

  it("falls back to empty defaults", () => {
    expect(
      resolveSetPrefill({
        setIndex: 0,
        lastSessionSets: [],
        currentSets: [],
        lastWorkingSet: null,
      }),
    ).toMatchObject({ weightKg: null, reps: DEFAULT_REPS });
  });

  it("preserves the set type when mirroring the previous session", () => {
    const warmup: PrefillSet = { type: "WARMUP", weightKg: 40, reps: 12 };
    expect(
      resolveSetPrefill({
        setIndex: 0,
        lastSessionSets: [warmup],
        currentSets: [],
        lastWorkingSet: null,
      }).type,
    ).toBe("WARMUP");
  });
});

describe("applyRecommendationToPlan", () => {
  const rec = (
    targetWeightKg: number | null,
    targetReps: number,
  ): Recommendation => ({
    action: "increase",
    targetWeightKg,
    targetReps,
    reason: "test",
  });

  it("passes the plan through without a recommendation", () => {
    const plan = [w(80, 8)];
    expect(applyRecommendationToPlan(plan, null)).toEqual(plan);
  });

  it("moves top-weight sets to the target, keeps back-offs and warm-ups", () => {
    const plan: PrefillSet[] = [
      { type: "WARMUP", weightKg: 40, reps: 12 },
      w(80, 8),
      w(80, 8),
      w(70, 10), // back-off set
    ];
    const result = applyRecommendationToPlan(plan, rec(82.5, 8));
    expect(result[0]).toMatchObject({ type: "WARMUP", weightKg: 40 });
    expect(result[1]).toMatchObject({ weightKg: 82.5, reps: 8 });
    expect(result[2]).toMatchObject({ weightKg: 82.5, reps: 8 });
    expect(result[3]).toMatchObject({ weightKg: 70, reps: 10 });
  });

  it("applies a deload target to every former top-weight set", () => {
    const result = applyRecommendationToPlan([w(80, 5), w(80, 5)], rec(72.5, 8));
    expect(result.every((s) => s.weightKg === 72.5 && s.reps === 8)).toBe(true);
  });

  it("moves bodyweight top-rep sets to the target reps", () => {
    const result = applyRecommendationToPlan(
      [w(null, 10), w(null, 8)],
      rec(null, 11),
    );
    expect(result[0]).toMatchObject({ weightKg: null, reps: 11 });
    expect(result[1]).toMatchObject({ weightKg: null, reps: 8 });
  });
});

describe("buildPlannedSets", () => {
  it("mirrors the previous session including warm-ups", () => {
    const lastSessionSets: PrefillSet[] = [
      { type: "WARMUP", weightKg: 40, reps: 12 },
      w(70, 10),
      w(70, 9),
    ];
    const plan = buildPlannedSets({ lastSessionSets, lastWorkingSet: null });
    expect(plan).toHaveLength(3);
    expect(plan[0]).toMatchObject({ type: "WARMUP", weightKg: 40 });
    expect(plan[2]).toMatchObject({ weightKg: 70, reps: 9 });
  });

  it("builds a default plan from the last working set", () => {
    const plan = buildPlannedSets({
      lastSessionSets: [],
      lastWorkingSet: w(60, 12),
    });
    expect(plan).toHaveLength(DEFAULT_PLANNED_SETS);
    expect(plan.every((s) => s.weightKg === 60 && s.reps === 12)).toBe(true);
  });

  it("builds an empty default plan with no history at all", () => {
    const plan = buildPlannedSets({ lastSessionSets: [], lastWorkingSet: null });
    expect(plan).toHaveLength(DEFAULT_PLANNED_SETS);
    expect(plan[0]).toMatchObject({ weightKg: null, reps: DEFAULT_REPS });
  });
});
