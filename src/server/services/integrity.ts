// Data integrity audit: the checks that matter after years of accumulated
// data. Report-only — findings are surfaced, fixes stay explicit. Runs via
// `npm run db:check` and embeds its summary in every export.
import { computePrHistory } from "@/lib/pr-engine";
import { normalizeName } from "@/lib/import/matching";
import { prisma } from "@/lib/prisma";
import { workoutDayKey } from "@/lib/timezone";
import { buildExerciseSessions } from "./prs";
import { getOwnerUser } from "./user";

export type IntegrityIssue = {
  check: string;
  level: "warn" | "fail";
  detail: string;
};

export type IntegrityReport = {
  ok: boolean;
  checkedAt: string;
  counts: {
    workouts: number;
    sets: number;
    exercises: number;
    records: number;
    templates: number;
  };
  issues: IntegrityIssue[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Exercises replayed at once in the PR check — one by one took minutes. */
const REPLAY_CONCURRENCY = 8;

/** What's stored — five counts, cheap enough for every Settings view. */
export async function getDataCounts(): Promise<IntegrityReport["counts"]> {
  const user = await getOwnerUser();
  const [workouts, sets, exercises, records, templates] = await Promise.all([
    prisma.workout.count({ where: { userId: user.id, deletedAt: null } }),
    prisma.workoutSet.count({
      where: { workoutExercise: { workout: { userId: user.id, deletedAt: null } } },
    }),
    prisma.exercise.count({ where: { deletedAt: null } }),
    prisma.personalRecord.count({ where: { userId: user.id } }),
    prisma.template.count({ where: { userId: user.id, deletedAt: null } }),
  ]);
  return { workouts, sets, exercises, records, templates };
}

/** `timeZone` only shapes the dates in issue text — the user's calendar day. */
export async function runIntegrityChecks(timeZone: string): Promise<IntegrityReport> {
  const user = await getOwnerUser();
  const issues: IntegrityIssue[] = [];
  const counts = await getDataCounts();

  // 1. Stale active workouts (forgotten sessions).
  const staleActive = await prisma.workout.findMany({
    where: {
      userId: user.id,
      completedAt: null,
      deletedAt: null,
      date: { lt: new Date(Date.now() - DAY_MS) },
    },
    select: { id: true, name: true, date: true, importBatchId: true },
  });
  for (const workout of staleActive) {
    issues.push({
      check: "stale-active",
      level: "warn",
      detail: `“${workout.name}” has been in progress since ${workoutDayKey(workout, timeZone)} — finish or discard it`,
    });
  }

  // 2. Completed workouts holding no completed sets.
  const emptyCompleted = await prisma.workout.findMany({
    where: {
      userId: user.id,
      completedAt: { not: null },
      deletedAt: null,
      exercises: { none: { sets: { some: { completedAt: { not: null } } } } },
    },
    select: { id: true, name: true, date: true, importBatchId: true },
  });
  for (const workout of emptyCompleted) {
    issues.push({
      check: "empty-completed",
      level: "warn",
      detail: `Completed workout “${workout.name}” (${workoutDayKey(workout, timeZone)}) has no completed sets`,
    });
  }

  // 3. Planned sets inside completed workouts (finish should have removed them).
  const plannedInCompleted = await prisma.workoutSet.count({
    where: {
      completedAt: null,
      workoutExercise: {
        workout: { userId: user.id, completedAt: { not: null }, deletedAt: null },
      },
    },
  });
  if (plannedInCompleted > 0) {
    issues.push({
      check: "planned-in-completed",
      level: "warn",
      detail: `${plannedInCompleted} planned (never logged) sets sit inside completed workouts`,
    });
  }

  // 4. Implausible set values.
  const implausible = await prisma.workoutSet.count({
    where: {
      workoutExercise: { workout: { userId: user.id, deletedAt: null } },
      OR: [{ reps: { lte: 0 } }, { weightKg: { lt: 0 } }, { weightKg: { gt: 500 } }],
    },
  });
  if (implausible > 0) {
    issues.push({
      check: "implausible-sets",
      level: "warn",
      detail: `${implausible} sets have implausible values (reps ≤ 0 or weight outside 0–500 kg)`,
    });
  }

  // 5. Exercises whose names collide after normalization (import hazard).
  const allExercises = await prisma.exercise.findMany({
    where: { deletedAt: null },
    select: { name: true },
  });
  const byNormalized = new Map<string, string[]>();
  for (const exercise of allExercises) {
    const key = normalizeName(exercise.name);
    byNormalized.set(key, [...(byNormalized.get(key) ?? []), exercise.name]);
  }
  for (const [, names] of byNormalized) {
    if (names.length > 1) {
      issues.push({
        check: "duplicate-exercise-names",
        level: "warn",
        detail: `Exercises collide after normalization: ${names.join(" / ")}`,
      });
    }
  }

  // 6. PR replay diff — the strongest check: stored records must exactly
  // equal what the engine derives from completed history.
  const exercisesWithData = await prisma.workoutExercise.findMany({
    where: { workout: { userId: user.id, completedAt: { not: null }, deletedAt: null } },
    select: { exerciseId: true },
    distinct: ["exerciseId"],
  });
  const withRecords = await prisma.personalRecord.findMany({
    where: { userId: user.id },
    select: { exerciseId: true },
    distinct: ["exerciseId"],
  });
  const exerciseIds = [
    ...new Set([
      ...exercisesWithData.map((row) => row.exerciseId),
      ...withRecords.map((row) => row.exerciseId),
    ]),
  ];

  const canonical = (record: {
    type: string;
    value: number;
    date: Date;
    workoutId: string | null;
    isBaseline: boolean;
  }) =>
    `${record.type}|${record.value}|${record.date.toISOString()}|${record.workoutId}|${record.isBaseline}`;

  async function replay(exerciseId: string): Promise<IntegrityIssue | null> {
    const [sessions, stored] = await Promise.all([
      buildExerciseSessions(prisma, user.id, exerciseId),
      prisma.personalRecord.findMany({
        where: { userId: user.id, exerciseId },
      }),
    ]);
    const expected = computePrHistory(sessions)
      .map((r) => canonical({ ...r, workoutId: r.workoutId }))
      .sort();
    const actual = stored.map(canonical).sort();
    if (expected.join("\n") === actual.join("\n")) return null;
    const exercise = await prisma.exercise.findUnique({
      where: { id: exerciseId },
      select: { name: true },
    });
    return {
      check: "pr-replay-diff",
      level: "fail",
      detail: `Stored records for ${exercise?.name ?? exerciseId} differ from engine replay (${actual.length} stored vs ${expected.length} expected)`,
    };
  }

  // In batches: fast, without holding every pooled connection at once.
  for (let i = 0; i < exerciseIds.length; i += REPLAY_CONCURRENCY) {
    const batch = await Promise.all(exerciseIds.slice(i, i + REPLAY_CONCURRENCY).map(replay));
    for (const issue of batch) if (issue) issues.push(issue);
  }

  return {
    ok: issues.every((issue) => issue.level !== "fail"),
    checkedAt: new Date().toISOString(),
    counts,
    issues,
  };
}
