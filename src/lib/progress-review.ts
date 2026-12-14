// The Progress tab (v1.5): a calendar period so far — this month, quarter or
// year in the user's zone — against the same number of days at the start of
// the previous period. "December so far" is compared with 1–14 November, never
// with all of November, so a half-finished month doesn't read as a drop.
//
// Pure: the service fetches workouts and records for both spans; this module
// counts, buckets and ranks them. Days are calendar-day numbers (days since
// 1970-01-01 on the user's calendar), so DST never shifts a boundary.

import type { PersonalRecordType, SetType } from "@prisma/client";
import { formatSet } from "./compare";
import { MONTHS, MONTHS_LONG } from "./dates";
import { epleyOneRepMax, setVolumeKg } from "./formulas";
import { RECORD_ORDER, RECORD_SHORT, formatRecordValue } from "./record-format";
import { startOfZonedDay, zonedParts } from "./timezone";
import { plural } from "./utils";
import type {
  ProgressBucketDTO,
  ProgressMoverDTO,
  ProgressPeriod,
  ProgressRecordRowDTO,
  ProgressReviewDTO,
  ProgressStatDTO,
} from "@/types/analytics";

const DAY_MS = 86_400_000;

/** Smallest best-set gain that counts as moving up (1%). */
export const MOVER_MIN_CHANGE = 0.01;
export const MOVER_LIMIT = 5;

export function parseProgressPeriod(value: unknown): ProgressPeriod {
  return value === "quarter" || value === "year" ? value : "month";
}

// ── Calendar days ─────────────────────────────────────────────────────

/** Month may overflow either way (13 = January next year, 0 = December before). */
function dayOf(year: number, month: number, day: number): number {
  return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
}

function calendar(day: number) {
  const date = new Date(day * DAY_MS);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday: date.getUTCDay(),
  };
}

/** The user's calendar day of an instant. */
export function zonedDay(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  return dayOf(p.year, p.month, p.day);
}

/** The instant a calendar day starts in the zone — query bounds. */
export function startOfDay(day: number, timeZone: string): Date {
  const c = calendar(day);
  return startOfZonedDay(c.year, c.month, c.day, timeZone);
}

// ── Window ────────────────────────────────────────────────────────────

/** All bounds are calendar days, end-exclusive. */
export type ProgressWindow = {
  period: ProgressPeriod;
  /** This period so far: [start, end), through today. */
  start: number;
  end: number;
  /** First day of the next period — the chart spans the whole period. */
  periodEnd: number;
  /** The same number of days from the start of the previous period. */
  prevStart: number;
  prevEnd: number;
  title: string;
  compareLabel: string;
};

const MONTHS_PER: Record<ProgressPeriod, number> = { month: 1, quarter: 3, year: 12 };

function rangeLabel(from: number, to: number, todayYear: number): string {
  const a = calendar(from);
  const b = calendar(to);
  const year = b.year === todayYear ? "" : ` ${b.year}`;
  if (from === to) return `${a.day} ${MONTHS[a.month - 1]}${year}`;
  if (a.month === b.month) return `${a.day}–${b.day} ${MONTHS[b.month - 1]}${year}`;
  return `${a.day} ${MONTHS[a.month - 1]} – ${b.day} ${MONTHS[b.month - 1]}${year}`;
}

function periodName(period: ProgressPeriod, day: number, todayYear: number): string {
  const c = calendar(day);
  const year = c.year === todayYear ? "" : ` ${c.year}`;
  if (period === "month") return `${MONTHS_LONG[c.month - 1]}${year}`;
  if (period === "quarter") return `Q${(c.month - 1) / 3 + 1}${year}`;
  return String(c.year);
}

export function progressWindow(
  period: ProgressPeriod,
  now: Date,
  timeZone: string,
): ProgressWindow {
  const today = zonedParts(now, timeZone);
  const months = MONTHS_PER[period];
  const firstMonth = Math.floor((today.month - 1) / months) * months + 1;

  const start = dayOf(today.year, firstMonth, 1);
  const periodEnd = dayOf(today.year, firstMonth + months, 1);
  const prevStart = dayOf(today.year, firstMonth - months, 1);
  const end = dayOf(today.year, today.month, today.day) + 1;

  const previousLength = start - prevStart;
  const span = Math.min(end - start, previousLength);
  const prevEnd = prevStart + span;

  return {
    period,
    start,
    end,
    periodEnd,
    prevStart,
    prevEnd,
    title: periodName(period, start, today.year),
    compareLabel:
      span === previousLength
        ? periodName(period, prevStart, today.year)
        : rangeLabel(prevStart, prevEnd - 1, today.year),
  };
}

// ── Buckets ───────────────────────────────────────────────────────────

type Frame = { from: number; to: number; label: string };

/** Days for a month, weeks (from Monday) for a quarter, months for a year. */
export function bucketFrames(window: ProgressWindow): Frame[] {
  const { period, start, periodEnd } = window;
  const frames: Frame[] = [];
  if (period === "month") {
    for (let day = start; day < periodEnd; day++) {
      const c = calendar(day);
      frames.push({ from: day, to: day + 1, label: `${c.day} ${MONTHS[c.month - 1]}` });
    }
  } else if (period === "quarter") {
    const monday = start - ((calendar(start).weekday + 6) % 7);
    for (let week = monday; week < periodEnd; week += 7) {
      const from = Math.max(week, start);
      const c = calendar(from);
      frames.push({
        from,
        to: Math.min(week + 7, periodEnd),
        label: `${c.day} ${MONTHS[c.month - 1]}`,
      });
    }
  } else {
    const year = calendar(start).year;
    for (let month = 1; month <= 12; month++) {
      frames.push({
        from: dayOf(year, month, 1),
        to: dayOf(year, month + 1, 1),
        label: MONTHS[month - 1],
      });
    }
  }
  return frames;
}

// ── Review ────────────────────────────────────────────────────────────

export type ReviewSet = { type: SetType; weightKg: number | null; reps: number };

export type ReviewWorkout = {
  date: Date;
  exercises: { exerciseId: string; name: string; sets: ReviewSet[] }[];
};

export type ReviewRecord = {
  type: PersonalRecordType;
  value: number;
  reps: number | null;
  date: Date;
  workoutId: string | null;
  exerciseId: string;
  name: string;
};

function workingSets(sets: ReviewSet[]): ReviewSet[] {
  return sets.filter((set) => set.type !== "WARMUP" && set.reps > 0);
}

/** Best weighted set by estimated 1RM, and best bodyweight set by reps. */
type Best = {
  weighted: { weightKg: number; reps: number; e1rm: number } | null;
  bodyweight: { reps: number } | null;
};

function improveBest(best: Best, sets: ReviewSet[]): void {
  for (const set of workingSets(sets)) {
    if (set.weightKg) {
      const e1rm = epleyOneRepMax(set.weightKg, set.reps);
      if (!best.weighted || e1rm > best.weighted.e1rm) {
        best.weighted = { weightKg: set.weightKg, reps: set.reps, e1rm };
      }
    } else if (!best.bodyweight || set.reps > best.bodyweight.reps) {
      best.bodyweight = { reps: set.reps };
    }
  }
}

/**
 * Like for like only: weighted bests compare by estimated 1RM; bodyweight
 * bests by reps, and only when neither span had a weighted set (a weighted
 * dip after bodyweight dips is progress, but there's no honest percentage).
 */
function moverOf(
  exerciseId: string,
  name: string,
  current: Best,
  previous: Best,
): { gain: number; mover: ProgressMoverDTO } | null {
  if (current.weighted && previous.weighted) {
    const gain = current.weighted.e1rm / previous.weighted.e1rm - 1;
    if (gain < MOVER_MIN_CHANGE) return null;
    return {
      gain,
      mover: {
        exerciseId,
        name,
        from: formatSet(previous.weighted),
        to: formatSet(current.weighted),
        change: `+${Math.round(gain * 100)}%`,
      },
    };
  }
  if (!current.weighted && !previous.weighted && current.bodyweight && previous.bodyweight) {
    const delta = current.bodyweight.reps - previous.bodyweight.reps;
    const gain = delta / previous.bodyweight.reps;
    if (gain < MOVER_MIN_CHANGE) return null;
    return {
      gain,
      mover: {
        exerciseId,
        name,
        from: formatSet({ weightKg: null, reps: previous.bodyweight.reps }),
        to: formatSet({ weightKg: null, reps: current.bodyweight.reps }),
        change: `+${plural(delta, "rep")}`,
      },
    };
  }
  return null;
}

function recordRows(records: ReviewRecord[], timeZone: string): ProgressRecordRowDTO[] {
  const groups = new Map<string, ReviewRecord[]>();
  for (const record of records) {
    const key = `${record.workoutId ?? zonedDay(record.date, timeZone)}:${record.exerciseId}`;
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return [...groups.entries()]
    .map(([key, group]) => {
      const ordered = [...group].sort(
        (a, b) => RECORD_ORDER.indexOf(a.type) - RECORD_ORDER.indexOf(b.type),
      );
      return {
        key,
        exerciseId: ordered[0].exerciseId,
        name: ordered[0].name,
        date: ordered[0].date.toISOString(),
        value: formatRecordValue(ordered[0]),
        kind: RECORD_SHORT[ordered[0].type],
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
}

export function buildProgressReview(
  window: ProgressWindow,
  workouts: ReviewWorkout[],
  records: ReviewRecord[],
  timeZone: string,
): ProgressReviewDTO {
  const inCurrent = (day: number) => day >= window.start && day < window.end;
  const inPrevious = (day: number) => day >= window.prevStart && day < window.prevEnd;

  const frames = bucketFrames(window);
  const buckets: ProgressBucketDTO[] = frames.map((frame) => ({
    startMs: startOfDay(frame.from, timeZone).getTime(),
    label: frame.label,
    volumeKg: 0,
    sets: 0,
    reps: 0,
    sessions: 0,
  }));

  const workoutCount: ProgressStatDTO = { current: 0, previous: 0 };
  const volume: ProgressStatDTO = { current: 0, previous: 0 };
  const bests = new Map<string, { name: string; current: Best; previous: Best }>();

  for (const workout of workouts) {
    const day = zonedDay(workout.date, timeZone);
    const current = inCurrent(day);
    if (!current && !inPrevious(day)) continue;

    let workoutVolume = 0;
    let workoutSets = 0;
    let workoutReps = 0;
    for (const entry of workout.exercises) {
      for (const set of workingSets(entry.sets)) {
        workoutVolume += setVolumeKg(set.weightKg, set.reps);
        workoutSets += 1;
        workoutReps += set.reps;
      }
      const best = bests.get(entry.exerciseId) ?? {
        name: entry.name,
        current: { weighted: null, bodyweight: null },
        previous: { weighted: null, bodyweight: null },
      };
      improveBest(current ? best.current : best.previous, entry.sets);
      bests.set(entry.exerciseId, best);
    }

    if (current) {
      workoutCount.current += 1;
      volume.current += workoutVolume;
      const index = frames.findIndex((frame) => day >= frame.from && day < frame.to);
      if (index >= 0) {
        buckets[index].volumeKg += workoutVolume;
        buckets[index].sets += workoutSets;
        buckets[index].reps += workoutReps;
        buckets[index].sessions += 1;
      }
    } else {
      workoutCount.previous += 1;
      volume.previous += workoutVolume;
    }
  }

  const recordCount: ProgressStatDTO = { current: 0, previous: 0 };
  const currentRecords: ReviewRecord[] = [];
  for (const record of records) {
    const day = zonedDay(record.date, timeZone);
    if (inCurrent(day)) {
      recordCount.current += 1;
      currentRecords.push(record);
    } else if (inPrevious(day)) {
      recordCount.previous += 1;
    }
  }

  const movers = [...bests.entries()]
    .map(([exerciseId, best]) => moverOf(exerciseId, best.name, best.current, best.previous))
    .filter((ranked) => ranked !== null)
    .sort((a, b) => b.gain - a.gain || a.mover.name.localeCompare(b.mover.name))
    .slice(0, MOVER_LIMIT)
    .map((ranked) => ranked.mover);

  return {
    period: window.period,
    title: window.title,
    compareLabel: window.compareLabel,
    workouts: workoutCount,
    volumeKg: {
      current: Math.round(volume.current),
      previous: Math.round(volume.previous),
    },
    records: recordCount,
    buckets: buckets.map((bucket) => ({ ...bucket, volumeKg: Math.round(bucket.volumeKg) })),
    recordRows: recordRows(currentRecords, timeZone),
    movers,
  };
}

// ── Display ───────────────────────────────────────────────────────────

/** "8.4 t", "152 t", "3,450 t" — hero-sized volume. */
export function formatTonnes(volumeKg: number): string {
  const tonnes = volumeKg / 1000;
  const digits = tonnes < 10 ? 1 : 0;
  return `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: digits }).format(tonnes)} t`;
}

/** "+2", "−1", "Same"; "+8%" for percent stats; null when there's nothing to compare. */
export function describeDelta(
  stat: ProgressStatDTO,
  mode: "count" | "percent",
): { label: string; direction: "up" | "down" | "same" } | null {
  if (mode === "percent") {
    if (stat.previous === 0) return null;
    const pct = Math.round((stat.current / stat.previous - 1) * 100);
    if (pct === 0) return { label: "Same", direction: "same" };
    return pct > 0
      ? { label: `+${pct}%`, direction: "up" }
      : { label: `−${Math.abs(pct)}%`, direction: "down" };
  }
  const diff = stat.current - stat.previous;
  if (diff === 0) return { label: "Same", direction: "same" };
  return diff > 0
    ? { label: `+${diff}`, direction: "up" }
    : { label: `−${Math.abs(diff)}`, direction: "down" };
}
