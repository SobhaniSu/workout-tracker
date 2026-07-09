import { describe, expect, it } from "vitest";
import { computePrHistory, type Session, type SessionSet } from "./pr-engine";

let setCounter = 0;
const set = (
  weightKg: number | null,
  reps: number,
  type: SessionSet["type"] = "WORKING",
): SessionSet => ({ setId: `s${++setCounter}`, type, weightKg, reps });

const session = (
  workoutId: string,
  day: number,
  sets: SessionSet[],
): Session => ({ workoutId, date: new Date(2026, 0, day), sets });

describe("computePrHistory", () => {
  it("treats the first session as baseline records", () => {
    const records = computePrHistory([
      session("w1", 1, [set(80, 8), set(80, 8)]),
    ]);
    const types = records.map((r) => r.type).sort();
    expect(types).toEqual([
      "MAX_E1RM",
      "MAX_REPS",
      "MAX_SESSION_VOLUME",
      "MAX_WEIGHT",
    ]);
    expect(records.every((r) => r.isBaseline)).toBe(true);
  });

  it("records improvements per type across sessions", () => {
    const records = computePrHistory([
      session("w1", 1, [set(80, 8)]),
      session("w2", 8, [set(82.5, 8)]),
    ]);
    const weightPRs = records.filter((r) => r.type === "MAX_WEIGHT");
    expect(weightPRs).toHaveLength(2);
    expect(weightPRs[0].isBaseline).toBe(true);
    expect(weightPRs[1]).toMatchObject({
      value: 82.5,
      workoutId: "w2",
      isBaseline: false,
    });
  });

  it("does not record on equal values", () => {
    const records = computePrHistory([
      session("w1", 1, [set(80, 8)]),
      session("w2", 8, [set(80, 8)]),
    ]);
    expect(records.filter((r) => r.type === "MAX_WEIGHT")).toHaveLength(1);
    expect(records.filter((r) => r.type === "MAX_SESSION_VOLUME")).toHaveLength(1);
  });

  it("ignores warm-up sets entirely", () => {
    const records = computePrHistory([
      session("w1", 1, [set(60, 10)]),
      session("w2", 8, [set(100, 15, "WARMUP"), set(60, 10)]),
    ]);
    expect(records.filter((r) => r.type === "MAX_WEIGHT")).toHaveLength(1);
  });

  it("computes e1RM with Epley and records the achieving set", () => {
    const records = computePrHistory([
      session("w1", 1, [set(100, 1)]),
      session("w2", 8, [set(95, 5)]), // e1RM ≈ 110.8 > 100
    ]);
    const e1rmPRs = records.filter((r) => r.type === "MAX_E1RM");
    expect(e1rmPRs).toHaveLength(2);
    expect(e1rmPRs[1].value).toBeCloseTo(110.83, 1);
    expect(e1rmPRs[1].reps).toBe(5);
  });

  it("tracks session volume across all non-warm-up sets", () => {
    const records = computePrHistory([
      session("w1", 1, [set(80, 8), set(80, 8)]), // 1280
      session("w2", 8, [set(80, 8), set(80, 8), set(80, 6)]), // 1760
    ]);
    const volumePRs = records.filter((r) => r.type === "MAX_SESSION_VOLUME");
    expect(volumePRs).toHaveLength(2);
    expect(volumePRs[1].value).toBe(1760);
  });

  it("counts bodyweight reps for MAX_REPS but never weight PRs", () => {
    const records = computePrHistory([
      session("w1", 1, [set(null, 10)]),
      session("w2", 8, [set(null, 12)]),
    ]);
    expect(records.filter((r) => r.type === "MAX_REPS")).toHaveLength(2);
    expect(records.filter((r) => r.type === "MAX_WEIGHT")).toHaveLength(0);
    expect(records.filter((r) => r.type === "MAX_E1RM")).toHaveLength(0);
  });
});
