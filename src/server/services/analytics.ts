// Analytics data retrieval. Fetches raw completed-session data and delegates
// every calculation to the pure modules in lib/analytics — no business logic
// lives here, none lives in components.
import { computeLifetimeStats } from "@/lib/analytics/exercise-stats";
import {
  detectExerciseProgress,
  windowedTrend,
  TREND_THRESHOLD,
} from "@/lib/analytics/progress";
import {
  recommendNextSession,
  type Recommendation,
} from "@/lib/analytics/recommendation";
import { measureSessions } from "@/lib/analytics/session-metrics";
import type { MeasuredSession } from "@/lib/analytics/types";
import { MUSCLE_GROUP_LABELS, PR_TYPE_LABELS } from "@/lib/constants";
import { formatMonthYear, weekdayAndDay } from "@/lib/dates";
import { setVolumeKg } from "@/lib/formulas";
import { prisma } from "@/lib/prisma";
import { startOfZonedDay, zonedParts } from "@/lib/timezone";
import { formatWeight } from "@/lib/utils";
import type {
  CurrentPRDTO,
  DashboardInsightDTO,
  ExerciseAnalyticsDTO,
  SessionPointDTO,
  TimelineEventDTO,
  TimelineMonthDTO,
  TimelinePageDTO,
} from "@/types/analytics";
import type { MuscleGroup } from "@prisma/client";
import { getOwnerUser } from "./user";

const DAY_MS = 24 * 60 * 60 * 1000;

// ── Exercise analytics ────────────────────────────────────────────────

type SessionRow = {
  workoutId: string;
  workoutName: string;
  date: Date;
  notes: string | null;
  sets: SessionPointDTO["sets"];
};

/** Completed sessions for one exercise, merged per workout, ascending. */
async function getExerciseSessionRows(
  userId: string,
  exerciseId: string,
): Promise<SessionRow[]> {
  const entries = await prisma.workoutExercise.findMany({
    where: {
      exerciseId,
      workout: { userId, completedAt: { not: null }, deletedAt: null },
    },
    include: {
      sets: { where: { completedAt: { not: null } }, orderBy: { order: "asc" } },
      workout: { select: { id: true, name: true, date: true } },
    },
    orderBy: { workout: { date: "asc" } },
  });

  const byWorkout = new Map<string, SessionRow>();
  for (const entry of entries) {
    if (entry.sets.length === 0) continue;
    const sets = entry.sets.map((set) => ({
      type: set.type,
      weightKg: set.weightKg,
      reps: set.reps,
      rpe: set.rpe,
    }));
    const existing = byWorkout.get(entry.workout.id);
    if (existing) {
      existing.sets.push(...sets);
      existing.notes = existing.notes ?? entry.notes;
    } else {
      byWorkout.set(entry.workout.id, {
        workoutId: entry.workout.id,
        workoutName: entry.workout.name,
        date: entry.workout.date,
        notes: entry.notes,
        sets,
      });
    }
  }
  return [...byWorkout.values()].sort(
    (a, b) => a.date.getTime() - b.date.getTime(),
  );
}

export async function getExerciseAnalytics(
  exerciseId: string,
): Promise<ExerciseAnalyticsDTO | null> {
  const user = await getOwnerUser();
  const exercise = await prisma.exercise.findFirst({
    where: { id: exerciseId, deletedAt: null },
    include: { muscles: { orderBy: { role: "asc" } } },
  });
  if (!exercise) return null;

  const rows = await getExerciseSessionRows(user.id, exerciseId);
  const measured = measureSessions(
    rows.map((row) => ({ date: row.date, sets: row.sets })),
  );

  const sessions: SessionPointDTO[] = rows.map((row, index) => ({
    workoutId: row.workoutId,
    workoutName: row.workoutName,
    date: row.date.toISOString(),
    sets: row.sets,
    notes: row.notes,
    ...measured[index].metrics,
  }));

  const records = await prisma.personalRecord.findMany({
    where: { userId: user.id, exerciseId },
  });
  const bestByType = new Map<string, CurrentPRDTO>();
  for (const record of records) {
    const current = bestByType.get(record.type);
    if (!current || record.value > current.value) {
      bestByType.set(record.type, {
        type: record.type,
        value: record.value,
        reps: record.reps,
        date: record.date.toISOString(),
      });
    }
  }

  return {
    exercise: {
      id: exercise.id,
      name: exercise.name,
      category: exercise.category,
      equipment: exercise.equipment,
      notes: exercise.notes,
      muscles: exercise.muscles.map((m) => ({ muscle: m.muscle, role: m.role })),
    },
    sessions,
    stats: computeLifetimeStats(measured),
    currentPRs: [...bestByType.values()],
    insights: detectExerciseProgress(measured, new Date()),
    recommendation: recommendNextSession(measured),
  };
}

// ── Dashboard insights ────────────────────────────────────────────────

const PUSH_MUSCLES: MuscleGroup[] = [
  "CHEST",
  "UPPER_CHEST",
  "FRONT_DELTS",
  "SIDE_DELTS",
  "TRICEPS",
];
const PULL_MUSCLES: MuscleGroup[] = [
  "LATS",
  "TRAPS",
  "REAR_DELTS",
  "BICEPS",
  "FOREARMS",
];
const NEGLECT_AFTER_DAYS = 7;
const BALANCE_THRESHOLD = 0.25;

/**
 * One 90-day fetch feeds every insight in memory. Priority order:
 * PR > next-session recommendation > improvement > neglect > balance >
 * consistency. The dashboard takes the top slice; the insights page takes
 * the full feed.
 */
export async function getDashboardInsights(
  limit = 3,
): Promise<DashboardInsightDTO[]> {
  return (await getInsightFeed()).slice(0, limit);
}

export async function getInsightFeed(): Promise<DashboardInsightDTO[]> {
  const user = await getOwnerUser();
  const now = new Date();
  const since = new Date(now.getTime() - 90 * DAY_MS);

  const [workouts, recentPR] = await Promise.all([
    prisma.workout.findMany({
      where: {
        userId: user.id,
        completedAt: { not: null },
        deletedAt: null,
        date: { gte: since },
      },
      orderBy: { date: "asc" },
      include: {
        exercises: {
          include: {
            exercise: {
              select: {
                id: true,
                name: true,
                muscles: { where: { role: "PRIMARY" }, select: { muscle: true } },
              },
            },
            sets: {
              where: { completedAt: { not: null } },
              select: { type: true, weightKg: true, reps: true },
            },
          },
        },
      },
    }),
    prisma.personalRecord.findFirst({
      where: {
        userId: user.id,
        isBaseline: false,
        date: { gte: new Date(now.getTime() - 7 * DAY_MS) },
      },
      orderBy: { date: "desc" },
      include: { exercise: { select: { id: true, name: true } } },
    }),
  ]);

  const insights: DashboardInsightDTO[] = [];

  // 1. Fresh PR.
  if (recentPR) {
    insights.push({
      type: "pr",
      tone: "positive",
      message: `New record: ${recentPR.exercise.name}`,
      detail: `${PR_TYPE_LABELS[recentPR.type]} · ${
        recentPR.type === "MAX_REPS"
          ? `${recentPR.value} reps`
          : `${formatWeight(recentPR.value)} kg${recentPR.reps ? ` × ${recentPR.reps}` : ""}`
      }`,
      href: `/exercises/${recentPR.exercise.id}`,
    });
  }

  // 2. Biggest improver across exercises with enough recent history.
  const perExercise = new Map<
    string,
    { name: string; sessions: MeasuredSession[] }
  >();
  for (const workout of workouts) {
    for (const entry of workout.exercises) {
      if (entry.sets.length === 0) continue;
      const bucket = perExercise.get(entry.exercise.id) ?? {
        name: entry.exercise.name,
        sessions: [],
      };
      bucket.sessions.push(
        ...measureSessions([{ date: workout.date, sets: entry.sets }]),
      );
      perExercise.set(entry.exercise.id, bucket);
    }
  }

  // 2b. The exercise most "due" (frequently trained, longest untouched)
  // gets its next-session target surfaced directly on the dashboard.
  let due: {
    id: string;
    name: string;
    ageMs: number;
    recommendation: Recommendation;
  } | null = null;
  for (const [id, { name, sessions }] of perExercise) {
    if (sessions.length < 3) continue;
    const last = sessions[sessions.length - 1];
    const ageMs = now.getTime() - last.date.getTime();
    if (ageMs < 3 * DAY_MS) continue; // trained recently — nothing due
    const recommendation = recommendNextSession(sessions);
    if (!recommendation) continue;
    if (!due || ageMs > due.ageMs) {
      due = { id, name, ageMs, recommendation };
    }
  }
  if (due) {
    const target =
      due.recommendation.targetWeightKg !== null
        ? `${formatWeight(due.recommendation.targetWeightKg)} kg × ${due.recommendation.targetReps}`
        : `${due.recommendation.targetReps} reps`;
    insights.push({
      type: "recommendation",
      tone: "neutral",
      message: `Next ${due.name} session: ${target}`,
      detail: due.recommendation.reason,
      href: `/exercises/${due.id}`,
    });
  }
  let bestImprovement: { id: string; name: string; pct: number } | null = null;
  for (const [id, { name, sessions }] of perExercise) {
    if (sessions.length < 3) continue;
    const trend = windowedTrend(sessions, now);
    if (!trend || trend.change < TREND_THRESHOLD) continue;
    const pct = Math.round(trend.change * 1000) / 10;
    if (!bestImprovement || pct > bestImprovement.pct) {
      bestImprovement = { id, name, pct };
    }
  }
  if (bestImprovement) {
    insights.push({
      type: "improvement",
      tone: "positive",
      message: `${bestImprovement.name} is up ${bestImprovement.pct}% over the last 4 weeks`,
      href: `/exercises/${bestImprovement.id}`,
    });
  }

  // 3. Most neglected primary muscle group (trained before, stale now).
  const lastTrained = new Map<MuscleGroup, number>();
  for (const workout of workouts) {
    for (const entry of workout.exercises) {
      if (entry.sets.length === 0) continue;
      for (const { muscle } of entry.exercise.muscles) {
        const time = workout.date.getTime();
        if ((lastTrained.get(muscle) ?? 0) < time) lastTrained.set(muscle, time);
      }
    }
  }
  let mostNeglected: { muscle: MuscleGroup; days: number } | null = null;
  for (const [muscle, time] of lastTrained) {
    const days = Math.floor((now.getTime() - time) / DAY_MS);
    if (days >= NEGLECT_AFTER_DAYS && (!mostNeglected || days > mostNeglected.days)) {
      mostNeglected = { muscle, days };
    }
  }
  if (mostNeglected) {
    insights.push({
      type: "neglect",
      tone: "warning",
      message: `No ${MUSCLE_GROUP_LABELS[mostNeglected.muscle].toLowerCase()} work in ${mostNeglected.days} days`,
    });
  }

  // 4. Push/pull volume balance over the last 4 weeks.
  const balanceSince = now.getTime() - 28 * DAY_MS;
  let pushVolume = 0;
  let pullVolume = 0;
  for (const workout of workouts) {
    if (workout.date.getTime() < balanceSince) continue;
    for (const entry of workout.exercises) {
      const muscles = entry.exercise.muscles.map((m) => m.muscle);
      const isPush = muscles.some((m) => PUSH_MUSCLES.includes(m));
      const isPull = muscles.some((m) => PULL_MUSCLES.includes(m));
      if (!isPush && !isPull) continue;
      const volume = entry.sets
        .filter((set) => set.type !== "WARMUP")
        .reduce((sum, set) => sum + setVolumeKg(set.weightKg, set.reps), 0);
      if (isPush) pushVolume += volume;
      if (isPull) pullVolume += volume;
    }
  }
  if (pushVolume > 0 && pullVolume > 0) {
    const ratio = pushVolume / pullVolume;
    if (ratio >= 1 + BALANCE_THRESHOLD || ratio <= 1 / (1 + BALANCE_THRESHOLD)) {
      const heavier = ratio > 1 ? "Push" : "Pull";
      const pct = Math.round((Math.max(ratio, 1 / ratio) - 1) * 100);
      insights.push({
        type: "balance",
        tone: "neutral",
        message: `${heavier} volume is ${pct}% higher than ${heavier === "Push" ? "pull" : "push"} this month`,
      });
    }
  }

  // 5. Consistency: rolling 4 weeks vs the 4 before.
  const recentCount = workouts.filter(
    (w) => now.getTime() - w.date.getTime() < 28 * DAY_MS,
  ).length;
  const previousCount = workouts.filter((w) => {
    const age = now.getTime() - w.date.getTime();
    return age >= 28 * DAY_MS && age < 56 * DAY_MS;
  }).length;
  if (previousCount > 0 && Math.abs(recentCount - previousCount) >= 2) {
    const improved = recentCount > previousCount;
    insights.push({
      type: "consistency",
      tone: improved ? "positive" : "warning",
      message: improved
        ? `Consistency is up — ${recentCount} workouts in 4 weeks vs ${previousCount} before`
        : `Training frequency slipped — ${recentCount} workouts in 4 weeks vs ${previousCount} before`,
    });
  }

  return insights;
}

// ── Upcoming recommendations ──────────────────────────────────────────

export async function getUpcomingRecommendations(limit = 6): Promise<
  {
    exerciseId: string;
    name: string;
    daysSince: number;
    action: Recommendation["action"];
    targetWeightKg: number | null;
    targetReps: number;
    reason: string;
  }[]
> {
  const user = await getOwnerUser();
  const now = new Date();
  const since = new Date(now.getTime() - 28 * DAY_MS);
  const entries = await prisma.workoutExercise.findMany({
    where: {
      workout: {
        userId: user.id,
        completedAt: { not: null },
        deletedAt: null,
        date: { gte: since },
      },
    },
    include: {
      exercise: { select: { id: true, name: true } },
      sets: {
        where: { completedAt: { not: null } },
        select: { type: true, weightKg: true, reps: true },
      },
      workout: { select: { date: true } },
    },
    orderBy: { workout: { date: "asc" } },
  });

  const perExercise = new Map<
    string,
    { name: string; sessions: MeasuredSession[]; lastDate: Date }
  >();
  for (const entry of entries) {
    if (entry.sets.length === 0) continue;
    const bucket = perExercise.get(entry.exercise.id) ?? {
      name: entry.exercise.name,
      sessions: [],
      lastDate: entry.workout.date,
    };
    bucket.sessions.push(
      ...measureSessions([{ date: entry.workout.date, sets: entry.sets }]),
    );
    bucket.lastDate = entry.workout.date;
    perExercise.set(entry.exercise.id, bucket);
  }

  const rows = [];
  for (const [exerciseId, { name, sessions, lastDate }] of perExercise) {
    if (sessions.length < 2) continue;
    const recommendation = recommendNextSession(sessions);
    if (!recommendation) continue;
    rows.push({
      exerciseId,
      name,
      daysSince: Math.floor((now.getTime() - lastDate.getTime()) / DAY_MS),
      action: recommendation.action,
      targetWeightKg: recommendation.targetWeightKg,
      targetReps: recommendation.targetReps,
      reason: recommendation.reason,
    });
  }
  return rows.sort((a, b) => b.daysSince - a.daysSince).slice(0, limit);
}

// ── Periodic reviews ──────────────────────────────────────────────────

export type ReviewPeriod = "month" | "quarter" | "year";

export type TrainingReviewDTO = {
  period: ReviewPeriod;
  label: string;
  previousLabel: string;
  workouts: number;
  volumeKg: number;
  prCount: number;
  previous: { workouts: number; volumeKg: number; prCount: number };
  mostTrained: { name: string; sessions: number } | null;
  mostImproved: { id: string; name: string; pct: number } | null;
};

function periodBounds(period: ReviewPeriod, now: Date) {
  const year = now.getFullYear();
  if (period === "month") {
    const start = new Date(year, now.getMonth(), 1);
    const prevStart = new Date(year, now.getMonth() - 1, 1);
    const label = now.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    const previousLabel = prevStart.toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
    });
    return { start, prevStart, label, previousLabel };
  }
  if (period === "quarter") {
    const quarter = Math.floor(now.getMonth() / 3);
    const start = new Date(year, quarter * 3, 1);
    const prevStart = new Date(year, quarter * 3 - 3, 1);
    return {
      start,
      prevStart,
      label: `Q${quarter + 1} ${year}`,
      previousLabel: `Q${((quarter + 3) % 4) + 1} ${prevStart.getFullYear()}`,
    };
  }
  return {
    start: new Date(year, 0, 1),
    prevStart: new Date(year - 1, 0, 1),
    label: String(year),
    previousLabel: String(year - 1),
  };
}

export async function getTrainingReview(
  period: ReviewPeriod,
): Promise<TrainingReviewDTO> {
  const user = await getOwnerUser();
  const now = new Date();
  const { start, prevStart, label, previousLabel } = periodBounds(period, now);

  const [workouts, prCount, prevPrCount] = await Promise.all([
    prisma.workout.findMany({
      where: {
        userId: user.id,
        completedAt: { not: null },
        deletedAt: null,
        date: { gte: prevStart },
      },
      orderBy: { date: "asc" },
      include: {
        exercises: {
          include: {
            exercise: { select: { id: true, name: true } },
            sets: {
              where: { completedAt: { not: null } },
              select: { type: true, weightKg: true, reps: true },
            },
          },
        },
      },
    }),
    prisma.personalRecord.count({
      where: { userId: user.id, isBaseline: false, date: { gte: start } },
    }),
    prisma.personalRecord.count({
      where: {
        userId: user.id,
        isBaseline: false,
        date: { gte: prevStart, lt: start },
      },
    }),
  ]);

  const inPeriod = (date: Date) => date >= start;
  const volumeOf = (list: typeof workouts) =>
    Math.round(
      list.reduce(
        (sum, workout) =>
          sum +
          workout.exercises.reduce(
            (s, entry) =>
              s +
              entry.sets
                .filter((set) => set.type !== "WARMUP")
                .reduce((v, set) => v + setVolumeKg(set.weightKg, set.reps), 0),
            0,
          ),
        0,
      ),
    );

  const current = workouts.filter((w) => inPeriod(w.date));
  const previous = workouts.filter((w) => !inPeriod(w.date));

  // Most trained + most improved within the period.
  const sessionsByExercise = new Map<
    string,
    { name: string; current: number[]; previous: number[]; count: number }
  >();
  for (const workout of workouts) {
    for (const entry of workout.exercises) {
      if (entry.sets.length === 0) continue;
      const metrics = measureSessions([{ date: workout.date, sets: entry.sets }])[0]
        .metrics;
      const signal = metrics.bestE1rm ?? metrics.topReps;
      const bucket = sessionsByExercise.get(entry.exercise.id) ?? {
        name: entry.exercise.name,
        current: [],
        previous: [],
        count: 0,
      };
      if (inPeriod(workout.date)) {
        bucket.current.push(signal);
        bucket.count += 1;
      } else {
        bucket.previous.push(signal);
      }
      sessionsByExercise.set(entry.exercise.id, bucket);
    }
  }

  let mostTrained: TrainingReviewDTO["mostTrained"] = null;
  let mostImproved: TrainingReviewDTO["mostImproved"] = null;
  for (const [id, bucket] of sessionsByExercise) {
    if (bucket.count > 0 && (!mostTrained || bucket.count > mostTrained.sessions)) {
      mostTrained = { name: bucket.name, sessions: bucket.count };
    }
    if (bucket.current.length > 0 && bucket.previous.length > 0) {
      const currentBest = Math.max(...bucket.current);
      const previousBest = Math.max(...bucket.previous);
      if (previousBest > 0) {
        const pct = Math.round(((currentBest - previousBest) / previousBest) * 1000) / 10;
        if (pct >= 3 && (!mostImproved || pct > mostImproved.pct)) {
          mostImproved = { id, name: bucket.name, pct };
        }
      }
    }
  }

  return {
    period,
    label,
    previousLabel,
    workouts: current.length,
    volumeKg: volumeOf(current),
    prCount,
    previous: {
      workouts: previous.length,
      volumeKg: volumeOf(previous),
      prCount: prevPrCount,
    },
    mostTrained,
    mostImproved,
  };
}

// ── Timeline ──────────────────────────────────────────────────────────

/** Whole months per page; "Show earlier months" loads the next page. */
export const TIMELINE_MONTHS_PER_PAGE = 4;

/**
 * A page of the training journal: the newest `TIMELINE_MONTHS_PER_PAGE`
 * calendar months (in the user's zone) that start before `before`. Pages
 * always cut at a month boundary, so a month is never split.
 */
export async function getTimeline(
  timeZone: string,
  before?: Date,
): Promise<TimelinePageDTO> {
  const user = await getOwnerUser();
  const base = { userId: user.id, completedAt: { not: null }, deletedAt: null } as const;

  const newest = await prisma.workout.findFirst({
    where: { ...base, ...(before ? { date: { lt: before } } : {}) },
    orderBy: { date: "desc" },
    select: { date: true },
  });
  if (!newest) return { months: [], nextCursor: null };

  const top = zonedParts(newest.date, timeZone);
  const firstMonth = top.year * 12 + (top.month - 1) - (TIMELINE_MONTHS_PER_PAGE - 1);
  const cutoff = startOfZonedDay(Math.floor(firstMonth / 12), (firstMonth % 12) + 1, 1, timeZone);

  const [workouts, older] = await Promise.all([
    prisma.workout.findMany({
      where: { ...base, date: { gte: cutoff, ...(before ? { lt: before } : {}) } },
      orderBy: { date: "desc" },
      select: {
        id: true,
        date: true,
        name: true,
        location: true,
        durationMin: true,
        notes: true,
        exercises: { select: { _count: { select: { sets: true } } } },
        _count: { select: { records: { where: { isBaseline: false } } } },
      },
    }),
    prisma.workout.findFirst({ where: { ...base, date: { lt: cutoff } }, select: { id: true } }),
  ]);

  const months = new Map<string, TimelineMonthDTO>();
  for (const workout of workouts) {
    const label = formatMonthYear(workout.date, timeZone);
    const { weekday, day } = weekdayAndDay(workout.date, timeZone);
    const event: TimelineEventDTO = {
      kind: "workout",
      id: workout.id,
      date: workout.date.toISOString(),
      weekday,
      dayOfMonth: day,
      name: workout.name,
      location: workout.location,
      durationMin: workout.durationMin,
      exerciseCount: workout.exercises.length,
      setCount: workout.exercises.reduce((sum, entry) => sum + entry._count.sets, 0),
      notes: workout.notes,
      prCount: workout._count.records,
    };
    const month = months.get(label) ?? { label, workouts: 0, events: [] };
    month.workouts += 1;
    month.events.push(event);
    months.set(label, month);
  }
  return { months: [...months.values()], nextCursor: older ? cutoff.toISOString() : null };
}
