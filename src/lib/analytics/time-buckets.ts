// Time-range filtering and adaptive bucketing for the volume chart. One
// chart, honest bars: sessions for a month view, weeks for a quarter/half,
// months for a year or lifetime. Empty buckets are kept so gaps are visible.
// Weeks and months are calendar weeks and months in the user's zone, keyed
// and stepped as integers — a Monday's day number (+ 7) or a month index
// (+ 1). Instants are only derived for the chart: stepping an instant
// cursor drifts across DST (167/169-hour weeks) and can stall where DST
// skips midnight on the 1st.
import { dayMonthLabel, formatDayMonth, mondayDayOf, monthShortYearLabel } from "@/lib/dates";
import { dayNumber, startOfDay, zonedParts } from "@/lib/timezone";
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

/** Month index (year × 12 + month − 1) of the date's month in the zone. */
function monthIndexOf(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  return p.year * 12 + p.month - 1;
}

const yearOf = (index: number) => Math.floor(index / 12);
const monthOf = (index: number) => (index % 12) + 1;

/** The instant a month index starts (the 1st, 00:00) in the zone. */
function monthStartMs(index: number, timeZone: string): number {
  return startOfDay(dayNumber(yearOf(index), monthOf(index), 1), timeZone).getTime();
}

/**
 * Month-start ticks (local midnight on the 1st) between two instants, thinned
 * to at most `max` — evenly spaced day ticks repeat month labels on long
 * ranges.
 */
export function monthTicks(
  minMs: number,
  maxMs: number,
  timeZone: string,
  max = 6,
): number[] {
  const ticks: number[] = [];
  const last = monthIndexOf(new Date(maxMs), timeZone);
  for (let index = monthIndexOf(new Date(minMs), timeZone); index <= last; index += 1) {
    const tick = monthStartMs(index, timeZone);
    if (tick >= minMs && tick <= maxMs) ticks.push(tick);
  }
  const step = Math.max(1, Math.ceil(ticks.length / max));
  return ticks.filter((_, index) => index % step === 0);
}

/** One bucket per session, or per week/month with empty gaps filled. */
export function bucketSessions(
  sessions: MeasuredSession[],
  period: BucketPeriod,
  timeZone: string,
): VolumeBucket[] {
  if (sessions.length === 0) return [];
  const dayLabel = (ms: number) => formatDayMonth(new Date(ms), timeZone);

  if (period === "session") {
    return sessions.map((session) => ({
      startMs: session.date.getTime(),
      label: dayLabel(session.date.getTime()),
      volumeKg: session.metrics.volumeKg,
      sets: session.metrics.workingSets,
      reps: session.metrics.totalReps,
      sessions: 1,
    }));
  }

  // Integer keys: a Monday's day number, or a month index.
  const week = period === "week";
  const keyOf = (date: Date) => (week ? mondayDayOf(date, timeZone) : monthIndexOf(date, timeZone));
  const step = week ? 7 : 1;
  const empty = (key: number): VolumeBucket => ({
    startMs: week ? startOfDay(key, timeZone).getTime() : monthStartMs(key, timeZone),
    label: week ? dayMonthLabel(key) : monthShortYearLabel(yearOf(key), monthOf(key)),
    volumeKg: 0,
    sets: 0,
    reps: 0,
    sessions: 0,
  });

  const byKey = new Map<number, VolumeBucket>();
  for (const session of sessions) {
    const key = keyOf(session.date);
    const bucket = byKey.get(key) ?? empty(key);
    bucket.volumeKg = Math.round((bucket.volumeKg + session.metrics.volumeKg) * 100) / 100;
    bucket.sets += session.metrics.workingSets;
    bucket.reps += session.metrics.totalReps;
    bucket.sessions += 1;
    byKey.set(key, bucket);
  }

  const keys = [...byKey.keys()];
  const first = Math.min(...keys);
  const last = Math.max(...keys);
  const buckets: VolumeBucket[] = [];
  for (let key = first; key <= last; key += step) {
    buckets.push(byKey.get(key) ?? empty(key));
  }
  return buckets;
}
