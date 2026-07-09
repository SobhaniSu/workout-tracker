// Time-range filtering and adaptive bucketing for the volume chart. One
// chart, honest bars: sessions for a month view, weeks for a quarter/half,
// months for a year or lifetime. Empty buckets are kept so gaps are visible.
import { mondayMs, WEEK_MS } from "@/lib/dates";
import type { MeasuredSession } from "./types";

export type TimeRange = "30d" | "3m" | "6m" | "1y" | "all";

export const TIME_RANGES: { value: TimeRange; label: string }[] = [
  { value: "30d", label: "30D" },
  { value: "3m", label: "3M" },
  { value: "6m", label: "6M" },
  { value: "1y", label: "1Y" },
  { value: "all", label: "All" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

export function rangeStartMs(range: TimeRange, now: Date): number | null {
  switch (range) {
    case "30d":
      return now.getTime() - 30 * DAY_MS;
    case "3m":
      return now.getTime() - 91 * DAY_MS;
    case "6m":
      return now.getTime() - 182 * DAY_MS;
    case "1y":
      return now.getTime() - 365 * DAY_MS;
    case "all":
      return null;
  }
}

export function filterByRange(
  sessions: MeasuredSession[],
  range: TimeRange,
  now: Date,
): MeasuredSession[] {
  const start = rangeStartMs(range, now);
  if (start === null) return sessions;
  return sessions.filter((session) => session.date.getTime() >= start);
}

export type BucketPeriod = "session" | "week" | "month";

export function bucketPeriodFor(range: TimeRange): BucketPeriod {
  if (range === "30d") return "session";
  if (range === "3m" || range === "6m") return "week";
  return "month";
}

export type VolumeBucket = {
  startMs: number;
  label: string;
  volumeKg: number;
  sets: number;
  reps: number;
  sessions: number;
};

function shortDay(ms: number): string {
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
}

function monthLabel(ms: number): string {
  const date = new Date(ms);
  return `${date.toLocaleDateString("en-GB", { month: "short" })} ’${String(
    date.getFullYear(),
  ).slice(2)}`;
}

function monthStartMs(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
}

function nextMonthMs(ms: number): number {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime();
}

/** Sessions must be chronological. Week and month bucketing fill gaps. */
export function bucketSessions(
  sessions: MeasuredSession[],
  period: BucketPeriod,
): VolumeBucket[] {
  if (sessions.length === 0) return [];

  if (period === "session") {
    return sessions.map((session) => ({
      startMs: session.date.getTime(),
      label: shortDay(session.date.getTime()),
      volumeKg: session.metrics.volumeKg,
      sets: session.metrics.workingSets,
      reps: session.metrics.totalReps,
      sessions: 1,
    }));
  }

  const keyOf =
    period === "week"
      ? (date: Date) => mondayMs(date)
      : (date: Date) => monthStartMs(date);
  const advance =
    period === "week"
      ? (ms: number) => ms + WEEK_MS
      : (ms: number) => nextMonthMs(ms);
  const labelOf = period === "week" ? shortDay : monthLabel;

  const byKey = new Map<number, VolumeBucket>();
  for (const session of sessions) {
    const key = keyOf(session.date);
    const bucket =
      byKey.get(key) ??
      ({
        startMs: key,
        label: labelOf(key),
        volumeKg: 0,
        sets: 0,
        reps: 0,
        sessions: 0,
      } satisfies VolumeBucket);
    bucket.volumeKg = Math.round((bucket.volumeKg + session.metrics.volumeKg) * 100) / 100;
    bucket.sets += session.metrics.workingSets;
    bucket.reps += session.metrics.totalReps;
    bucket.sessions += 1;
    byKey.set(key, bucket);
  }

  const first = keyOf(sessions[0].date);
  const last = keyOf(sessions[sessions.length - 1].date);
  const buckets: VolumeBucket[] = [];
  for (let cursor = first; cursor <= last; cursor = advance(cursor)) {
    buckets.push(
      byKey.get(cursor) ?? {
        startMs: cursor,
        label: labelOf(cursor),
        volumeKg: 0,
        sets: 0,
        reps: 0,
        sessions: 0,
      },
    );
  }
  return buckets;
}
