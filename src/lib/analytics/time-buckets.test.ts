import { describe, expect, it } from "vitest";
import { measureSessions } from "./session-metrics";
import {
  bucketPeriodFor,
  bucketSessions,
  filterByRange,
  monthTicks,
  rangeStartMs,
} from "./time-buckets";

// Instants are explicit (never the test machine's zone); the zone is a
// parameter, the way the server passes the user's.
const UTC = "UTC";
const NOW = new Date("2026-07-08T12:00:00Z"); // Wed 8 Jul 2026

const at = (iso: string, volume = 800) =>
  measureSessions([
    {
      date: new Date(iso),
      sets: [{ type: "WORKING" as const, weightKg: volume / 8, reps: 8 }],
    },
  ])[0];
const session = (year: number, month: number, day: number, volume = 800) =>
  at(new Date(Date.UTC(year, month - 1, day, 12)).toISOString(), volume);

describe("rangeStartMs / filterByRange", () => {
  it("returns null for lifetime", () => {
    expect(rangeStartMs("all", NOW)).toBeNull();
  });

  it("filters sessions outside the range", () => {
    const sessions = [session(2026, 5, 1), session(2026, 7, 1)];
    const filtered = filterByRange(sessions, "30d", NOW);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].date.toISOString()).toBe("2026-07-01T12:00:00.000Z");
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
      UTC,
    );
    expect(buckets).toHaveLength(2);
    expect(buckets[1].volumeKg).toBe(1000);
  });

  it("merges same-week sessions and fills gap weeks with zeros", () => {
    // 6 Jan 2026 and 8 Jan are the same week (Mon 5 Jan); 20 Jan is two weeks on.
    const buckets = bucketSessions(
      [session(2026, 1, 6, 800), session(2026, 1, 8, 700), session(2026, 1, 20, 900)],
      "week",
      UTC,
    );
    expect(buckets).toHaveLength(3);
    expect(buckets[0]).toMatchObject({ volumeKg: 1500, sessions: 2, label: "5 Jan" });
    expect(buckets[1]).toMatchObject({ volumeKg: 0, sessions: 0, label: "12 Jan" });
    expect(buckets[2]).toMatchObject({ volumeKg: 900, sessions: 1, label: "19 Jan" });
  });

  it("buckets by month with gap filling and readable labels", () => {
    const buckets = bucketSessions(
      [session(2026, 1, 10), session(2026, 3, 10)],
      "month",
      UTC,
    );
    expect(buckets).toHaveLength(3);
    expect(buckets[0].label).toBe("Jan ’26");
    expect(buckets[1].volumeKg).toBe(0);
    expect(buckets[2].label).toBe("Mar ’26");
  });

  it("returns an empty array for no sessions", () => {
    expect(bucketSessions([], "week", UTC)).toEqual([]);
  });
});

describe("bucketSessions in the user's zone", () => {
  it("keeps every week Monday-labelled across spring DST (Madrid)", () => {
    // 19:00 in Madrid each Tuesday; the week of 23 Mar is 167 hours long.
    const buckets = bucketSessions(
      [
        at("2026-03-17T18:00:00Z"),
        at("2026-03-24T18:00:00Z"),
        at("2026-03-31T17:00:00Z"),
        at("2026-04-07T17:00:00Z"),
      ],
      "week",
      "Europe/Madrid",
    );
    expect(buckets.map((b) => b.label)).toEqual(["16 Mar", "23 Mar", "30 Mar", "6 Apr"]);
    expect(buckets.every((b) => b.sessions === 1)).toBe(true);
    expect(new Date(buckets[2].startMs).toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });

  it("fills gap weeks across a DST change without drifting", () => {
    const buckets = bucketSessions(
      [at("2026-03-17T18:00:00Z"), at("2026-04-07T17:00:00Z")],
      "week",
      "Europe/Madrid",
    );
    expect(buckets.map((b) => [b.label, b.sessions])).toEqual([
      ["16 Mar", 1],
      ["23 Mar", 0],
      ["30 Mar", 0],
      ["6 Apr", 1],
    ]);
  });

  it("keeps the week after autumn DST (Toronto, 169-hour week)", () => {
    const buckets = bucketSessions(
      [
        at("2026-10-27T22:00:00Z"), // Tue 18:00 EDT
        at("2026-11-03T23:00:00Z"), // Tue 18:00 EST
        at("2026-11-09T12:00:00Z"), // Mon 07:00 EST
      ],
      "week",
      "America/Toronto",
    );
    expect(buckets.map((b) => [b.label, b.sessions])).toEqual([
      ["26 Oct", 1],
      ["2 Nov", 1],
      ["9 Nov", 1],
    ]);
  });

  it("puts a Monday-morning session in its own week (Shanghai)", () => {
    const sundayEvening = at("2026-12-13T12:00:00Z"); // Sun 20:00 in Shanghai
    const mondayMorning = at("2026-12-13T23:30:00Z"); // Mon 07:30 in Shanghai
    const shanghai = bucketSessions([sundayEvening, mondayMorning], "week", "Asia/Shanghai");
    expect(shanghai.map((b) => [b.label, b.sessions])).toEqual([
      ["7 Dec", 1],
      ["14 Dec", 1],
    ]);
    // In UTC both are Sunday — the old server-zone answer.
    expect(bucketSessions([sundayEvening, mondayMorning], "week", UTC)).toHaveLength(1);
  });

  it("labels sessions and months by the user's calendar day", () => {
    const early = at("2026-01-31T20:00:00Z"); // 1 Feb, 04:00 in Shanghai
    expect(bucketSessions([early], "session", "Asia/Shanghai")[0].label).toBe("1 Feb");
    expect(bucketSessions([early], "month", "Asia/Shanghai")[0].label).toBe("Feb ’26");
    expect(bucketSessions([early], "month", UTC)[0].label).toBe("Jan ’26");
  });
});

describe("bucketSessions where DST skips midnight", () => {
  // America/Asuncion skipped 00:00 on 1 Oct 2023: an instant-based month
  // cursor used to stall there and loop forever.
  it("steps months past a skipped midnight on the 1st", () => {
    const sessions = [at("2023-09-15T16:00:00Z"), at("2023-11-15T16:00:00Z")];
    const buckets = bucketSessions(sessions, "month", "America/Asuncion");
    expect(buckets.map((b) => [b.label, b.sessions])).toEqual([
      ["Sep ’23", 1],
      ["Oct ’23", 0],
      ["Nov ’23", 1],
    ]);
    expect(new Date(buckets[1].startMs).toISOString()).toBe("2023-10-01T04:00:00.000Z");
    expect(
      monthTicks(Date.parse("2023-09-15T16:00:00Z"), Date.parse("2023-11-15T16:00:00Z"), "America/Asuncion"),
    ).toHaveLength(2);
  });

  it("keeps Monday weeks where a Monday's midnight is skipped (São Paulo 1997)", () => {
    const sessions = ["1997-09-30", "1997-10-07", "1997-10-14", "1997-10-21"].map((day) =>
      at(`${day}T15:00:00Z`),
    );
    const buckets = bucketSessions(sessions, "week", "America/Sao_Paulo");
    expect(buckets.map((b) => [b.label, b.sessions])).toEqual([
      ["29 Sep", 1],
      ["6 Oct", 1],
      ["13 Oct", 1],
      ["20 Oct", 1],
    ]);
  });

  it("fills the same range whatever order sessions come in", () => {
    const a = at("2026-01-06T12:00:00Z");
    const b = at("2026-01-20T12:00:00Z");
    expect(bucketSessions([b, a], "week", UTC)).toHaveLength(3);
  });
});

describe("monthTicks", () => {
  it("ticks local midnight on each 1st within the range", () => {
    const ticks = monthTicks(
      Date.parse("2026-01-15T12:00:00Z"),
      Date.parse("2026-04-15T12:00:00Z"),
      "Europe/Madrid",
    );
    expect(ticks.map((t) => new Date(t).toISOString())).toEqual([
      "2026-01-31T23:00:00.000Z",
      "2026-02-28T23:00:00.000Z",
      "2026-03-31T22:00:00.000Z", // summer time from 29 Mar
    ]);
  });

  it("thins long ranges to at most six ticks and crosses years", () => {
    const ticks = monthTicks(
      Date.parse("2025-11-10T00:00:00Z"),
      Date.parse("2026-12-10T00:00:00Z"),
      UTC,
    );
    expect(ticks.length).toBeLessThanOrEqual(6);
    expect(new Date(ticks[0]).toISOString()).toBe("2025-12-01T00:00:00.000Z");
    expect(new Date(ticks[1]).toISOString()).toBe("2026-03-01T00:00:00.000Z");
  });
});
