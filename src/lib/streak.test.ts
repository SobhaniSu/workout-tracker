import { describe, expect, it } from "vitest";
import { weeklyStreak } from "./streak";

// 2026-07-08 is a Wednesday; that week's Monday is 2026-07-06.
const NOW = new Date(2026, 6, 8);
const d = (month: number, day: number) => new Date(2026, month - 1, day);

describe("weeklyStreak", () => {
  it("returns 0 with no workouts", () => {
    expect(weeklyStreak([], NOW)).toBe(0);
  });

  it("counts consecutive weeks including the current one", () => {
    expect(
      weeklyStreak([d(7, 7), d(6, 30), d(6, 24)], NOW), // this week + 2 prior
    ).toBe(3);
  });

  it("does not break the streak when the current week is still empty", () => {
    expect(weeklyStreak([d(6, 30), d(6, 24)], NOW)).toBe(2);
  });

  it("breaks on a missed week", () => {
    expect(weeklyStreak([d(7, 7), d(6, 16)], NOW)).toBe(1);
  });

  it("counts multiple workouts in one week once", () => {
    expect(weeklyStreak([d(7, 6), d(7, 7), d(7, 8)], NOW)).toBe(1);
  });
});
