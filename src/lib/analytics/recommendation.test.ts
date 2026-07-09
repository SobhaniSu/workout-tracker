import { describe, expect, it } from "vitest";
import { recommendNextSession } from "./recommendation";
import { measureSessions } from "./session-metrics";
import type { AnalyticsSet } from "./types";

const w = (weightKg: number | null, reps: number): AnalyticsSet => ({
  type: "WORKING",
  weightKg,
  reps,
});

const day = (n: number) => new Date(2026, 5, n);

const recommend = (
  ...sessionSets: AnalyticsSet[][]
) =>
  recommendNextSession(
    measureSessions(sessionSets.map((sets, index) => ({ date: day(index + 1), sets }))),
  );

describe("recommendNextSession", () => {
  it("returns null without history or with warm-ups only", () => {
    expect(recommend()).toBeNull();
    expect(recommend([{ type: "WARMUP", weightKg: 40, reps: 12 }])).toBeNull();
  });

  it("recommends more weight when all top sets hit 8+ reps", () => {
    const rec = recommend([w(80, 8), w(80, 8), w(80, 8)])!;
    expect(rec).toMatchObject({ action: "increase", targetWeightKg: 82.5 });
    expect(rec.reason).toContain("82.5");
  });

  it("recommends earning a rep at 6–7 reps", () => {
    const rec = recommend([w(80, 7), w(80, 6)])!;
    expect(rec).toMatchObject({
      action: "add-rep",
      targetWeightKg: 80,
      targetReps: 7,
    });
  });

  it("does not increase from a single top set", () => {
    const rec = recommend([w(80, 10)])!;
    expect(rec.action).toBe("add-rep");
  });

  it("recommends repeating heavy low-rep work", () => {
    const rec = recommend([w(100, 3), w(100, 3)])!;
    expect(rec).toMatchObject({
      action: "repeat",
      targetWeightKg: 100,
      targetReps: 3,
    });
  });

  it("recommends a deload after an e1RM crash", () => {
    // Prior best: 90×7 → 111. Last: 80×5 → 93.3 (−16%).
    const rec = recommend([w(90, 7)], [w(80, 5)])!;
    expect(rec.action).toBe("reduce");
    expect(rec.targetWeightKg).toBe(72.5);
  });

  it("progresses bodyweight work by reps", () => {
    const rec = recommend([w(null, 9)], [w(null, 10)])!;
    expect(rec).toMatchObject({
      action: "add-rep",
      targetWeightKg: null,
      targetReps: 11,
    });
  });

  it("targets the previous best after a bodyweight regression", () => {
    const rec = recommend([w(null, 10)], [w(null, 8)])!;
    expect(rec).toMatchObject({ action: "maintain", targetReps: 10 });
  });

  it("respects a custom weight increment", () => {
    const rec = recommendNextSession(
      measureSessions([{ date: day(1), sets: [w(40, 8), w(40, 8)] }]),
      { incrementKg: 1.25 },
    )!;
    expect(rec).toMatchObject({ action: "increase", targetWeightKg: 41.25 });
  });
});
