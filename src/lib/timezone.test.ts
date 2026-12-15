import { describe, expect, it } from "vitest";
import {
  formatDayLabel,
  formatDayMonth,
  formatMonthShortYear,
  formatWeekdayDate,
  mondayDayOf,
  mondayMs,
  mondayOf,
} from "./dates";
import { weeklyStreak } from "./streak";
import {
  calendarDaysBetween,
  calendarOf,
  dayNumber,
  FALLBACK_TIME_ZONE,
  normalizeTimeZone,
  refreshesOnZoneChange,
  startOfDay,
  startOfZonedDay,
  workoutDayKey,
  zonedDay,
  zonedDayKey,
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

describe("calendar days", () => {
  it("round-trips day numbers, with month overflow", () => {
    const day = dayNumber(2026, 12, 15);
    expect(calendarOf(day)).toEqual({ year: 2026, month: 12, day: 15, weekday: 2 });
    expect(calendarOf(dayNumber(2026, 13, 1))).toMatchObject({ year: 2027, month: 1, day: 1 });
    expect(calendarOf(dayNumber(2026, 3, 0))).toMatchObject({ month: 2, day: 28 });
  });

  it("reads the zone's day for keys and gaps", () => {
    const earlyMonday = new Date("2026-12-13T23:30:00Z"); // 07:30 Monday in China
    expect(zonedDayKey(earlyMonday, "Asia/Shanghai")).toBe("2026-12-14");
    expect(zonedDayKey(earlyMonday, "UTC")).toBe("2026-12-13");
    expect(zonedDay(earlyMonday, "Asia/Shanghai") - zonedDay(earlyMonday, "UTC")).toBe(1);
  });

  it("counts calendar days, not 24-hour blocks", () => {
    const zone = "Asia/Shanghai";
    const lateMonday = new Date("2026-12-14T15:30:00Z"); // 23:30 Mon
    const earlyTuesday = new Date("2026-12-14T16:30:00Z"); // 00:30 Tue
    expect(calendarDaysBetween(lateMonday, earlyTuesday, zone)).toBe(1);
    expect(calendarDaysBetween(earlyTuesday, lateMonday, zone)).toBe(-1);
    expect(calendarDaysBetween(lateMonday, lateMonday, zone)).toBe(0);
  });

  it("counts across DST without losing or gaining a day", () => {
    const zone = "Europe/Madrid";
    // Sat 28 Mar 20:00 CET → Mon 30 Mar 08:00 CEST: 2 days, 35 hours.
    expect(
      calendarDaysBetween(new Date("2026-03-28T19:00:00Z"), new Date("2026-03-30T06:00:00Z"), zone),
    ).toBe(2);
    expect(startOfDay(dayNumber(2026, 3, 29), zone).toISOString()).toBe("2026-03-28T23:00:00.000Z");
  });
});

describe("weeks across DST", () => {
  it("finds each week's Monday midnight on both sides of a change", () => {
    const madrid = (iso: string) => new Date(mondayMs(new Date(iso), "Europe/Madrid")).toISOString();
    expect(madrid("2026-03-25T12:00:00Z")).toBe("2026-03-22T23:00:00.000Z"); // 167-hour week
    expect(madrid("2026-04-01T12:00:00Z")).toBe("2026-03-29T22:00:00.000Z");

    const toronto = (iso: string) =>
      new Date(mondayMs(new Date(iso), "America/Toronto")).toISOString();
    expect(toronto("2026-10-28T12:00:00Z")).toBe("2026-10-26T04:00:00.000Z"); // 169-hour week
    expect(toronto("2026-11-04T12:00:00Z")).toBe("2026-11-02T05:00:00.000Z");
  });

  it("numbers weeks so the next one is always 7 days on", () => {
    const zone = "Europe/Madrid";
    const before = mondayDayOf(new Date("2026-03-25T12:00:00Z"), zone);
    const after = mondayDayOf(new Date("2026-04-01T12:00:00Z"), zone);
    expect(after - before).toBe(7);
    expect(calendarOf(before)).toMatchObject({ month: 3, day: 23, weekday: 1 });
  });
});

describe("days whose midnight DST moves", () => {
  // 00:00 → 01:00: the day starts at the transition, not 23:00 the evening before.
  it.each([
    ["America/Santiago", 2026, 9, 6, "2026-09-06T04:00:00.000Z"],
    ["America/Havana", 2026, 3, 8, "2026-03-08T05:00:00.000Z"],
    ["Atlantic/Azores", 2026, 3, 29, "2026-03-29T01:00:00.000Z"],
    ["America/Asuncion", 2023, 10, 1, "2023-10-01T04:00:00.000Z"],
    // 01:00 → 00:00: midnight happens twice; the day starts at the first.
    ["Asia/Jerusalem", 2001, 9, 24, "2001-09-23T21:00:00.000Z"],
  ])("%s %i-%i-%i starts on its own day", (zone, y, m, d, expected) => {
    const start = startOfZonedDay(y, m, d, zone);
    expect(start.toISOString()).toBe(expected);
    expect(zonedParts(start, zone)).toMatchObject({ year: y, month: m, day: d });
    // One ms earlier is still the previous day.
    expect(zonedParts(new Date(start.getTime() - 1), zone).day).not.toBe(d);
  });
});

describe("zoned formatters", () => {
  const earlyMonday = new Date("2026-12-13T23:30:00Z"); // 07:30 Monday in China

  it("formats the user's calendar day", () => {
    expect(formatDayMonth(earlyMonday, "Asia/Shanghai")).toBe("14 Dec");
    expect(formatDayMonth(earlyMonday, "UTC")).toBe("13 Dec");
    expect(formatWeekdayDate(earlyMonday, "Asia/Shanghai")).toBe("Mon 14 Dec 2026");
    expect(formatMonthShortYear(new Date("2026-12-31T20:00:00Z"), "Asia/Shanghai")).toBe("Jan ’27");
  });

  it("labels today and yesterday by the user's midnight", () => {
    const now = new Date("2026-12-14T10:15:00Z"); // 18:15 Monday in China
    expect(formatDayLabel(earlyMonday.toISOString(), now, "Asia/Shanghai")).toBe("Today");
    expect(formatDayLabel(earlyMonday.toISOString(), now, "UTC")).toBe("Yesterday");
    expect(formatDayLabel("2026-12-10T12:00:00Z", now, "Asia/Shanghai")).toBe("Thu 10 Dec");
    expect(formatDayLabel("2025-12-10T12:00:00Z", now, "Asia/Shanghai")).toBe("Wed 10 Dec 2025");
  });
});

describe("refreshesOnZoneChange", () => {
  it("refreshes pages that only read", () => {
    for (const path of ["/", "/workouts", "/workouts/abc", "/exercises/abc", "/insights", "/settings"]) {
      expect(refreshesOnZoneChange(path)).toBe(true);
    }
  });

  it("never refreshes a page you're editing on", () => {
    for (const path of [
      "/workouts/active",
      "/workouts/abc/edit",
      "/templates/abc",
      "/import",
      "/signin",
    ]) {
      expect(refreshesOnZoneChange(path)).toBe(false);
    }
  });
});

describe("workoutDayKey", () => {
  const imported = { date: new Date("2026-12-13T12:00:00.000Z"), importBatchId: "import-x" };

  it("reads an imported workout by its stored day, in every zone", () => {
    for (const zone of ["Asia/Shanghai", "America/Toronto", "Pacific/Auckland", "Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
      expect(workoutDayKey(imported, zone)).toBe("2026-12-13");
    }
    // A plain zoned read would put it on the 14th from UTC+12.
    expect(zonedDayKey(imported.date, "Pacific/Auckland")).toBe("2026-12-14");
  });

  it("reads a live workout in the user's zone", () => {
    const live = { date: new Date("2026-12-13T23:30:00.000Z"), importBatchId: null };
    expect(workoutDayKey(live, "Asia/Shanghai")).toBe("2026-12-14");
    expect(workoutDayKey(live, "UTC")).toBe("2026-12-13");
    // Noon UTC exactly, but logged live: still an instant.
    const liveNoon = { date: new Date("2026-12-13T12:00:00.000Z"), importBatchId: null };
    expect(workoutDayKey(liveNoon, "Pacific/Auckland")).toBe("2026-12-14");
  });

  it("treats batch rows that aren't at noon UTC (sample data) as instants", () => {
    const sample = { date: new Date("2026-07-08T09:30:00.000Z"), importBatchId: "sample-data" };
    expect(workoutDayKey(sample, "Asia/Shanghai")).toBe("2026-07-08");
    expect(workoutDayKey(sample, "Pacific/Kiritimati")).toBe("2026-07-08");
    expect(workoutDayKey({ ...sample, date: new Date("2026-07-08T20:00:00.000Z") }, "Asia/Shanghai")).toBe("2026-07-09");
  });
});
