import { describe, expect, it } from "vitest";
import {
  bucketFrames,
  buildProgressReview,
  describeDelta,
  formatTonnes,
  parseProgressPeriod,
  progressWindow,
  type ReviewRecord,
  type ReviewSet,
  type ReviewWorkout,
} from "./progress-review";

const SHANGHAI = "Asia/Shanghai";
// 10:00 on Monday 14 December 2026 in Shanghai.
const NOW = new Date("2026-12-14T02:00:00Z");

const work = (weightKg: number | null, reps: number): ReviewSet => ({
  type: "WORKING",
  weightKg,
  reps,
});
const warmup = (weightKg: number, reps: number): ReviewSet => ({
  type: "WARMUP",
  weightKg,
  reps,
});

function workout(iso: string, ...exercises: [string, ReviewSet[]][]): ReviewWorkout {
  return {
    date: new Date(iso),
    exercises: exercises.map(([name, sets]) => ({ exerciseId: name, name, sets })),
  };
}

describe("parseProgressPeriod", () => {
  it("falls back to month for anything unknown", () => {
    expect(parseProgressPeriod("quarter")).toBe("quarter");
    expect(parseProgressPeriod("year")).toBe("year");
    expect(parseProgressPeriod(undefined)).toBe("month");
    expect(parseProgressPeriod(["year"])).toBe("month");
    expect(parseProgressPeriod("decade")).toBe("month");
  });
});

describe("progressWindow", () => {
  it("compares the month so far with the same days of last month", () => {
    const window = progressWindow("month", NOW, SHANGHAI);
    expect(window.title).toBe("December");
    expect(window.compareLabel).toBe("1–14 Nov");
    expect(window.end - window.start).toBe(14);
    expect(window.prevEnd - window.prevStart).toBe(14);
    expect(window.periodEnd - window.start).toBe(31);
  });

  it("uses the user's calendar, not the server's", () => {
    // 01:00 on 1 December in Shanghai is still 30 November in UTC.
    const window = progressWindow("month", new Date("2026-11-30T17:00:00Z"), SHANGHAI);
    expect(window.title).toBe("December");
    expect(window.compareLabel).toBe("1 Nov");
    expect(progressWindow("month", new Date("2026-11-30T17:00:00Z"), "UTC").title).toBe(
      "November",
    );
  });

  it("caps the comparison at the whole previous period", () => {
    const window = progressWindow("month", new Date("2027-03-31T04:00:00Z"), SHANGHAI);
    expect(window.compareLabel).toBe("February");
    expect(window.prevEnd).toBe(window.start);
  });

  it("names the year when the comparison falls in the year before", () => {
    expect(progressWindow("month", new Date("2027-01-10T04:00:00Z"), SHANGHAI).compareLabel).toBe(
      "1–10 Dec 2026",
    );
    const year = progressWindow("year", NOW, SHANGHAI);
    expect(year.title).toBe("2026");
    expect(year.compareLabel).toBe("1 Jan – 14 Dec 2025");
  });

  it("spans quarters by elapsed days", () => {
    const window = progressWindow("quarter", NOW, SHANGHAI);
    expect(window.title).toBe("Q4");
    // 1 Oct – 14 Dec is 75 days; the same 75 days of Q3 end on 13 Sep.
    expect(window.compareLabel).toBe("1 Jul – 13 Sep");
  });
});

describe("bucketFrames", () => {
  it("has a bar per day of the month", () => {
    const frames = bucketFrames(progressWindow("month", NOW, SHANGHAI));
    expect(frames).toHaveLength(31);
    expect(frames[0].label).toBe("1 Dec");
    expect(frames[30].label).toBe("31 Dec");
  });

  it("has a bar per week of the quarter, the first one starting on day one", () => {
    const frames = bucketFrames(progressWindow("quarter", NOW, SHANGHAI));
    // 1 Oct 2026 is a Thursday: the first bar covers Thu–Sun, then whole weeks.
    expect(frames.map((frame) => frame.label).slice(0, 3)).toEqual(["1 Oct", "5 Oct", "12 Oct"]);
    expect(frames[0].to - frames[0].from).toBe(4);
    expect(frames.at(-1)?.label).toBe("28 Dec");
    expect(frames).toHaveLength(14);
  });

  it("has a bar per month of the year", () => {
    const frames = bucketFrames(progressWindow("year", NOW, SHANGHAI));
    expect(frames.map((frame) => frame.label)).toEqual([
      "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ]);
  });
});

describe("buildProgressReview", () => {
  const window = progressWindow("month", NOW, SHANGHAI);

  it("counts workouts, volume and records in each span", () => {
    const records: ReviewRecord[] = [
      {
        type: "MAX_WEIGHT",
        value: 50,
        reps: 6,
        date: new Date("2026-12-03T12:00:00Z"),
        workoutId: "w1",
        exerciseId: "press",
        name: "Press",
      },
      {
        type: "MAX_REPS",
        value: 12,
        reps: null,
        date: new Date("2026-11-03T12:00:00Z"),
        workoutId: "w0",
        exerciseId: "dip",
        name: "Dip",
      },
      {
        type: "MAX_REPS",
        value: 13,
        reps: null,
        date: new Date("2026-11-25T12:00:00Z"), // after 14 Nov: not compared
        workoutId: "w9",
        exerciseId: "dip",
        name: "Dip",
      },
    ];
    const review = buildProgressReview(
      window,
      [
        workout("2026-12-03T12:00:00Z", ["Press", [warmup(20, 10), work(50, 6), work(50, 5)]]),
        // Imported for today at 12:00 UTC — later than "now", still today.
        workout("2026-12-14T12:00:00Z", ["Press", [work(50, 6)]]),
        workout("2026-11-03T12:00:00Z", ["Press", [work(50, 5)]]),
        workout("2026-11-25T12:00:00Z", ["Press", [work(100, 10)]]),
      ],
      records,
      SHANGHAI,
    );

    expect(review.workouts).toEqual({ current: 2, previous: 1 });
    expect(review.volumeKg).toEqual({ current: 850, previous: 250 }); // warm-ups excluded
    expect(review.records).toEqual({ current: 1, previous: 1 });
    expect(review.buckets[2]).toMatchObject({ label: "3 Dec", volumeKg: 550, sets: 2, sessions: 1 });
    expect(review.buckets[13]).toMatchObject({ label: "14 Dec", sessions: 1 });
    expect(review.buckets[20].sessions).toBe(0);
  });

  it("buckets a workout by the user's day", () => {
    // 23:30 UTC on 2 December is 07:30 on 3 December in Shanghai.
    const review = buildProgressReview(
      window,
      [workout("2026-12-02T23:30:00Z", ["Press", [work(50, 5)]])],
      [],
      SHANGHAI,
    );
    expect(review.buckets[2].sessions).toBe(1);
  });

  it("folds one exercise's records in one workout into a row", () => {
    const base = { date: new Date("2026-12-10T12:00:00Z"), workoutId: "w2", exerciseId: "curl", name: "Leg Curl" };
    const review = buildProgressReview(
      window,
      [],
      [
        { ...base, type: "MAX_E1RM", value: 137, reps: 10 },
        { ...base, type: "MAX_WEIGHT", value: 102.75, reps: 10 },
        { ...base, type: "MAX_SESSION_VOLUME", value: 2340, reps: null, exerciseId: "ext", name: "Back Extension" },
      ],
      SHANGHAI,
    );
    expect(review.records.current).toBe(3);
    expect(review.recordRows).toHaveLength(2);
    expect(review.recordRows[1]).toMatchObject({
      name: "Leg Curl",
      value: "102.75 kg × 10",
      kind: "Heaviest",
    });
    expect(review.recordRows[0]).toMatchObject({
      name: "Back Extension",
      value: "2,340 kg",
      kind: "Session volume",
    });
  });

  it("leads a row with Est. 1RM over Most reps (weight > e1RM > reps > volume)", () => {
    const base = { date: new Date("2026-12-10T12:00:00Z"), workoutId: "w2", exerciseId: "row", name: "Row" };
    const review = buildProgressReview(
      window,
      [],
      [
        { ...base, type: "MAX_SESSION_VOLUME", value: 2400, reps: null },
        { ...base, type: "MAX_REPS", value: 14, reps: 14 },
        { ...base, type: "MAX_E1RM", value: 82.6667, reps: 14 },
      ],
      SHANGHAI,
    );
    expect(review.recordRows).toHaveLength(1);
    expect(review.recordRows[0]).toMatchObject({ value: "82.7 kg", kind: "Est. 1RM" });
  });

  it("ranks exercises whose best set improved, like for like", () => {
    const review = buildProgressReview(
      window,
      [
        workout(
          "2026-11-05T12:00:00Z",
          ["Incline Press", [work(45, 5), work(45, 5)]],
          ["Pull-up", [work(null, 12)]],
          ["Dip", [work(20, 8)]],
          ["Row", [work(60, 10)]],
          ["Curl", [work(15, 10)]],
        ),
        workout(
          "2026-12-05T12:00:00Z",
          ["Incline Press", [work(47.5, 6), warmup(60, 8)]],
          ["Pull-up", [work(null, 15)]],
          ["Dip", [work(null, 20)]], // weighted before, bodyweight now: no honest %
          ["Row", [work(60, 9)]], // went down
          ["Curl", [work(15, 10)]], // same
        ),
      ],
      [],
      SHANGHAI,
    );
    expect(review.movers).toEqual([
      { exerciseId: "Pull-up", name: "Pull-up", from: "BW × 12", to: "BW × 15", change: "+3 reps" },
      {
        exerciseId: "Incline Press",
        name: "Incline Press",
        from: "45 kg × 5",
        to: "47.5 kg × 6",
        change: "+9%",
      },
    ]);
  });
});

describe("describeDelta", () => {
  it("labels count and percent changes", () => {
    expect(describeDelta({ current: 10, previous: 9 }, "count")).toEqual({ label: "+1", direction: "up" });
    expect(describeDelta({ current: 7, previous: 9 }, "count")).toEqual({ label: "−2", direction: "down" });
    expect(describeDelta({ current: 3, previous: 3 }, "count")).toEqual({ label: "Same", direction: "same" });
    expect(describeDelta({ current: 108, previous: 100 }, "percent")).toEqual({ label: "+8%", direction: "up" });
    expect(describeDelta({ current: 5000, previous: 0 }, "percent")).toBeNull();
  });
});

describe("formatTonnes", () => {
  it("keeps one decimal below 10 t", () => {
    expect(formatTonnes(0)).toBe("0 t");
    expect(formatTonnes(8_440)).toBe("8.4 t");
    expect(formatTonnes(152_340)).toBe("152 t");
    expect(formatTonnes(3_450_120)).toBe("3,450 t");
  });
});
