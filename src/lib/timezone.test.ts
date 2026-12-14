import { describe, expect, it } from "vitest";
import { mondayOf } from "./dates";
import { weeklyStreak } from "./streak";
import {
  FALLBACK_TIME_ZONE,
  normalizeTimeZone,
  startOfZonedDay,
  zonedParts,
} from "./timezone";

describe("normalizeTimeZone", () => {
  it("keeps valid IANA zones", () => {
    expect(normalizeTimeZone("Asia/Shanghai")).toBe("Asia/Shanghai");
    expect(normalizeTimeZone("Europe/Berlin")).toBe("Europe/Berlin");
  });

  it("falls back for missing or invalid cookie values", () => {
    expect(normalizeTimeZone(undefined)).toBe(FALLBACK_TIME_ZONE);
    expect(normalizeTimeZone("")).toBe(FALLBACK_TIME_ZONE);
    expect(normalizeTimeZone("Not/AZone")).toBe(FALLBACK_TIME_ZONE);
    expect(normalizeTimeZone("x".repeat(200))).toBe(FALLBACK_TIME_ZONE);
  });
});

describe("zonedParts", () => {
  // The reported bug: 18:15 in China is 10:15 on the (UTC) server, which
  // greeted "Good morning".
  const evening = new Date("2026-12-14T10:15:00Z");

  it("reads the wall clock in the user's zone, not the server's", () => {
    expect(zonedParts(evening, "Asia/Shanghai")).toMatchObject({
      year: 2026, month: 12, day: 14, hour: 18, minute: 15, weekday: 1,
    });
    expect(zonedParts(evening, "UTC").hour).toBe(10);
  });

  it("rolls the calendar day over at the user's midnight", () => {
    const earlyMonday = new Date("2026-12-13T23:30:00Z"); // 07:30 Monday in China
    expect(zonedParts(earlyMonday, "Asia/Shanghai")).toMatchObject({ day: 14, weekday: 1, hour: 7 });
    expect(zonedParts(earlyMonday, "UTC")).toMatchObject({ day: 13, weekday: 0 });
  });
});

describe("startOfZonedDay", () => {
  it("finds local midnight as an instant", () => {
    expect(startOfZonedDay(2026, 12, 14, "Asia/Shanghai").toISOString()).toBe("2026-12-13T16:00:00.000Z");
    expect(startOfZonedDay(2026, 12, 14, "UTC").toISOString()).toBe("2026-12-14T00:00:00.000Z");
  });

  it("handles both sides of a DST change", () => {
    // Europe/Berlin switches to summer time on Sunday 2026-03-29.
    expect(startOfZonedDay(2026, 3, 29, "Europe/Berlin").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(startOfZonedDay(2026, 3, 30, "Europe/Berlin").toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });
});

describe("week boundaries in the user's zone", () => {
  it("puts a 7:30 am Monday workout in the new week", () => {
    const earlyMonday = new Date("2026-12-13T23:30:00Z");
    expect(mondayOf(earlyMonday, "Asia/Shanghai").toISOString()).toBe("2026-12-13T16:00:00.000Z");
    // In UTC it is still Sunday, so the server used to count it in last week.
    expect(mondayOf(earlyMonday, "UTC").toISOString()).toBe("2026-12-07T00:00:00.000Z");
  });

  it("keeps a streak going across a DST week", () => {
    const zone = "Europe/Berlin";
    const workouts = [
      new Date("2026-03-17T17:00:00Z"), // week of 16 Mar
      new Date("2026-03-25T17:00:00Z"), // week of 23 Mar (167 h long)
      new Date("2026-03-31T16:00:00Z"), // week of 30 Mar
    ];
    expect(weeklyStreak(workouts, new Date("2026-04-01T08:00:00Z"), zone)).toBe(3);
  });

  it("counts a Monday-morning workout in the current week's streak", () => {
    const zone = "Asia/Shanghai";
    const workouts = [new Date("2026-12-13T23:30:00Z"), new Date("2026-12-08T10:00:00Z")];
    expect(weeklyStreak(workouts, new Date("2026-12-14T10:15:00Z"), zone)).toBe(2);
  });
});
