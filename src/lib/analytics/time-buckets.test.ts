import { describe, expect, it } from "vitest";
import { measureSessions } from "./session-metrics";
import {
  bucketPeriodFor,
  bucketSessions,
  filterByRange,
  rangeStartMs,
} from "./time-buckets";

const NOW = new Date(2026, 6, 8); // Wed 8 Jul 2026

const session = (year: number, month: number, day: number, volume = 800) =>
  measureSessions([
    {
      date: new Date(year, month - 1, day),
      sets: [{ type: "WORKING" as const, weightKg: volume / 8, reps: 8 }],
    },
  ])[0];

describe("rangeStartMs / filterByRange", () => {
  it("returns null for lifetime", () => {
    expect(rangeStartMs("all", NOW)).toBeNull();
  });

  it("filters sessions outside the range", () => {
    const sessions = [session(2026, 5, 1), session(2026, 7, 1)];
    const filtered = filterByRange(sessions, "30d", NOW);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].date.getMonth()).toBe(6);
  });
});

describe("bucketPeriodFor", () => {
  it("adapts granularity to the range", () => {
    expect(bucketPeriodFor("30d")).toBe("session");
    expect(bucketPeriodFor("3m")).toBe("week");
    expect(bucketPeriodFor("6m")).toBe("week");
    expect(bucketPeriodFor("1y")).toBe("month");
    expect(bucketPeriodFor("all")).toBe("month");
  });
});

describe("bucketSessions", () => {
  it("returns one bucket per session for the session period", () => {
    const buckets = bucketSessions(
      [session(2026, 7, 1, 800), session(2026, 7, 3, 1000)],
      "session",
    );
    expect(buckets).toHaveLength(2);
    expect(buckets[1].volumeKg).toBe(1000);
  });

  it("merges same-week sessions and fills gap weeks with zeros", () => {
    // 6 Jan 2026 and 8 Jan are the same week (Mon 5 Jan); 20 Jan is two weeks on.
    const buckets = bucketSessions(
      [session(2026, 1, 6, 800), session(2026, 1, 8, 700), session(2026, 1, 20, 900)],
      "week",
    );
    expect(buckets).toHaveLength(3);
    expect(buckets[0]).toMatchObject({ volumeKg: 1500, sessions: 2 });
    expect(buckets[1]).toMatchObject({ volumeKg: 0, sessions: 0 });
    expect(buckets[2]).toMatchObject({ volumeKg: 900, sessions: 1 });
  });

  it("buckets by month with gap filling and readable labels", () => {
    const buckets = bucketSessions(
      [session(2026, 1, 10), session(2026, 3, 10)],
      "month",
    );
    expect(buckets).toHaveLength(3);
    expect(buckets[0].label).toBe("Jan ’26");
    expect(buckets[1].volumeKg).toBe(0);
    expect(buckets[2].label).toBe("Mar ’26");
  });

  it("returns an empty array for no sessions", () => {
    expect(bucketSessions([], "week")).toEqual([]);
  });
});
