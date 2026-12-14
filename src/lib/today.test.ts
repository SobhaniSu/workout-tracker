import { describe, expect, it } from "vitest";
import { formatDayLabel } from "./dates";
import { pickNextUp } from "./next-up";
import { trainedDaysThisWeek, usualPerWeek } from "./week";

const at = (iso: string) => new Date(iso);
const w = (name: string, iso: string) => ({ name, date: at(iso) });

describe("pickNextUp", () => {
  // The user's real week: Legs Thu, Push Fri, Pull Sat, Shoulder Arms Mon.
  const rotation = [
    w("Legs", "2026-11-26T10:00:00Z"),
    w("Push", "2026-11-27T10:00:00Z"),
    w("Pull", "2026-11-29T10:00:00Z"),
    w("Shoulder Arms", "2026-11-30T10:00:00Z"),
    w("Legs", "2026-12-10T10:00:00Z"),
    w("Push", "2026-12-11T10:00:00Z"),
    w("Pull", "2026-12-12T10:00:00Z"),
    w("Shoulder Arms", "2026-12-14T10:00:00Z"),
  ];
  const now = at("2026-12-14T12:00:00Z");

  it("picks the regular split trained longest ago, as its latest session", () => {
    expect(pickNextUp(rotation, now)).toEqual(w("Legs", "2026-12-10T10:00:00Z"));
  });

  it("ignores one-off sessions and names case-insensitively", () => {
    const withOneOff = [...rotation, w("Upper body", "2026-12-01T10:00:00Z"), w("legs", "2026-12-13T10:00:00Z")];
    // "legs" on the 13th is the same split, so Push (11th) is now due.
    expect(pickNextUp(withOneOff, now)?.name).toBe("Push");
  });

  it("counts today's imported session even before 12:00 UTC", () => {
    // Imports are stored at noon UTC; at 10:15 UTC that is "in the future".
    const morning = at("2026-12-14T10:15:00Z");
    const imported = rotation.map((workout) =>
      workout.date.toISOString().startsWith("2026-12-14")
        ? w(workout.name, "2026-12-14T12:00:00Z")
        : workout,
    );
    expect(pickNextUp(imported, morning)?.name).toBe("Legs");
  });

  it("only looks at the last four weeks", () => {
    const old = [w("Legs", "2026-10-01T10:00:00Z"), w("Legs", "2026-10-03T10:00:00Z")];
    expect(pickNextUp(old, now)).toBeNull();
  });

  it("returns null without any repeated workout", () => {
    expect(pickNextUp([w("Push", "2026-12-11T10:00:00Z")], now)).toBeNull();
    expect(pickNextUp([], now)).toBeNull();
  });
});

describe("this week", () => {
  const zone = "Asia/Shanghai";
  const now = at("2026-12-17T10:00:00Z"); // Thursday evening in China

  it("marks the trained days Monday-first in the user's zone", () => {
    const dates = [
      at("2026-12-13T23:30:00Z"), // Monday 07:30 in China (Sunday in UTC)
      at("2026-12-16T11:00:00Z"), // Wednesday
      at("2026-12-12T11:00:00Z"), // last week
    ];
    expect(trainedDaysThisWeek(dates, now, zone)).toEqual([true, false, true, false, false, false, false]);
  });

  it("averages the last complete weeks", () => {
    const dates: Date[] = [];
    // 8 weeks before this one, 4 workouts each (Tue–Fri).
    for (let week = 1; week <= 8; week += 1)
      for (let day = 1; day <= 4; day += 1)
        dates.push(new Date(Date.UTC(2026, 11, 15 - week * 7 + day, 10)));
    dates.push(at("2026-12-15T10:00:00Z")); // this week: not counted
    expect(usualPerWeek(dates, now, zone)).toBe(4);
    expect(usualPerWeek([], now, zone)).toBe(0);
  });
});

describe("formatDayLabel", () => {
  const zone = "Asia/Shanghai";
  const now = at("2026-12-14T10:15:00Z");

  it("says Today and Yesterday by the user's calendar", () => {
    expect(formatDayLabel("2026-12-13T23:30:00Z", now, zone)).toBe("Today"); // 07:30 Mon in China
    expect(formatDayLabel("2026-12-13T12:00:00Z", now, zone)).toBe("Yesterday");
  });

  it("uses weekday, day and month, plus the year when it differs", () => {
    expect(formatDayLabel("2026-12-12T12:00:00Z", now, zone)).toBe("Sat 12 Dec");
    expect(formatDayLabel("2025-12-12T12:00:00Z", now, zone)).toBe("Fri 12 Dec 2025");
  });
});
