import { describe, expect, it } from "vitest";
import { weeklyStreak } from "./streak";

// 2026-07-08 is a Wednesday; that week's Monday is 2026-07-06. Noon UTC,
// with the zone given explicitly — never the machine's own zone.
const ZONE = "UTC";
const NOW = new Date(Date.UTC(2026, 6, 8, 12));
const d = (month: number, day: number) => new Date(Date.UTC(2026, month - 1, day, 12));

describe("weeklyStreak", () => {
  it("returns 0 with no workouts", () => {
    expect(weeklyStreak([], NOW, ZONE)).toBe(0);
  });

  it("counts consecutive weeks including the current one", () => {
    expect(
      weeklyStreak([d(7, 7), d(6, 30), d(6, 24)], NOW, ZONE), // this week + 2 prior
    ).toBe(3);
  });

  it("does not break the streak when the current week is still empty", () => {
    expect(weeklyStreak([d(6, 30), d(6, 24)], NOW, ZONE)).toBe(2);
  });

  it("breaks on a missed week", () => {
    expect(weeklyStreak([d(7, 7), d(6, 16)], NOW, ZONE)).toBe(1);
  });

  it("counts multiple workouts in one week once", () => {
    expect(weeklyStreak([d(7, 6), d(7, 7), d(7, 8)], NOW, ZONE)).toBe(1);
  });
});
