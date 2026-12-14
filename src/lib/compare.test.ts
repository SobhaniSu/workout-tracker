import { describe, expect, it } from "vitest";
import { compareTopSets, describeComparison, formatSetsCompact, topSet } from "./compare";

const s = (weightKg: number | null, reps: number, type = "WORKING") => ({ type, weightKg, reps });

describe("topSet", () => {
  it("takes the heaviest working set, then the most reps", () => {
    expect(topSet([s(100, 8), s(140, 3), s(140, 4), s(120, 6)])).toEqual(s(140, 4));
  });

  it("ignores warm-ups unless they are all there is", () => {
    expect(topSet([s(60, 10, "WARMUP"), s(50, 8)])).toEqual(s(50, 8));
    expect(topSet([s(60, 10, "WARMUP")])).toEqual(s(60, 10, "WARMUP"));
    expect(topSet([])).toBeNull();
  });
});

describe("compareTopSets", () => {
  it("reports a weight change first", () => {
    expect(compareTopSets([s(52.5, 8)], [s(50, 10)])).toEqual({ kind: "weight", deltaKg: 2.5 });
    expect(compareTopSets([s(45, 10)], [s(50, 6)])).toEqual({ kind: "weight", deltaKg: -5 });
  });

  it("compares total reps at the same top weight", () => {
    // 50 × 6, 5, 5 after 50 × 5, 5, 4: 16 vs 14 reps at 50 kg.
    expect(compareTopSets([s(50, 6), s(50, 5), s(50, 5)], [s(50, 5), s(50, 5), s(50, 4)])).toEqual({ kind: "reps", delta: 2 });
    // The user's incline dumbbell press: same best set, one more rep in set 2.
    expect(compareTopSets([s(42, 5), s(42, 5), s(42, 5)], [s(42, 5), s(42, 4), s(42, 5)])).toEqual({ kind: "reps", delta: 1 });
    expect(compareTopSets([s(50, 5)], [s(50, 5)])).toEqual({ kind: "same" });
  });

  it("only counts reps at the top weight, not back-off sets or warm-ups", () => {
    expect(
      compareTopSets([s(20, 12, "WARMUP"), s(42, 5), s(42, 5), s(40, 8)], [s(42, 5), s(42, 4), s(42, 5)]),
    ).toEqual({ kind: "reps", delta: -4 });
  });

  it("treats bodyweight as 0 kg and handles no history", () => {
    expect(compareTopSets([s(25, 10)], [s(null, 12)])).toEqual({ kind: "weight", deltaKg: 25 });
    expect(compareTopSets([s(null, 14)], [s(null, 12)])).toEqual({ kind: "reps", delta: 2 });
    expect(compareTopSets([s(50, 5)], null)).toEqual({ kind: "first" });
  });

  it("avoids float noise from lbs conversions", () => {
    expect(compareTopSets([s(34, 12)], [s(31.8, 9)])).toEqual({ kind: "weight", deltaKg: 2.2 });
  });
});

describe("describeComparison", () => {
  it("labels changes with signs and units", () => {
    expect(describeComparison({ kind: "weight", deltaKg: 2.5 })).toEqual({ label: "+2.5 kg", tone: "up" });
    expect(describeComparison({ kind: "weight", deltaKg: -5 })).toEqual({ label: "−5 kg", tone: "down" });
    expect(describeComparison({ kind: "reps", delta: 1 })).toEqual({ label: "+1 rep", tone: "up" });
    expect(describeComparison({ kind: "reps", delta: -2 })).toEqual({ label: "−2 reps", tone: "down" });
    expect(describeComparison({ kind: "first" }).label).toBe("First time");
    expect(describeComparison({ kind: "same" })).toEqual({ label: "Same", tone: "neutral" });
  });
});

describe("formatSetsCompact", () => {
  it("shares the weight across consecutive sets", () => {
    expect(formatSetsCompact([s(50, 6), s(50, 5), s(50, 5)])).toBe("50 kg × 6, 5, 5");
  });

  it("separates weights and skips warm-ups", () => {
    expect(formatSetsCompact([s(60, 10, "WARMUP"), s(100, 8), s(120, 6), s(140, 3), s(140, 3)])).toBe(
      "100 kg × 8 · 120 kg × 6 · 140 kg × 3, 3",
    );
    expect(formatSetsCompact([s(null, 13), s(null, 12)])).toBe("BW × 13, 12");
  });
});
