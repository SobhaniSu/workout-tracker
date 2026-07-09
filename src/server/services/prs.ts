// PR persistence: replays completed history through the pure engine and
// replaces stored records. Runs inside the caller's transaction so a failed
// finish/edit never leaves half-updated records.
import { computePrHistory, type Session } from "@/lib/pr-engine";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

/** PRs achieved in one workout, for detail pages and summaries. */
export async function getWorkoutPRs(workoutId: string) {
  return prisma.personalRecord.findMany({
    where: { workoutId },
    include: { exercise: { select: { name: true } } },
    orderBy: { value: "desc" },
  });
}

/** Completed sessions for one exercise in PR-engine shape (merged per workout). */
export async function buildExerciseSessions(
  db: Tx | typeof prisma,
  userId: string,
  exerciseId: string,
): Promise<Session[]> {
  const entries = await db.workoutExercise.findMany({
    where: {
      exerciseId,
      workout: { userId, completedAt: { not: null }, deletedAt: null },
    },
    include: {
      sets: { where: { completedAt: { not: null } }, orderBy: { order: "asc" } },
      workout: { select: { id: true, date: true } },
    },
    orderBy: { workout: { date: "asc" } },
  });

  // An exercise can appear more than once in a workout — merge into one session.
  const byWorkout = new Map<string, Session>();
  for (const entry of entries) {
    if (entry.sets.length === 0) continue;
    const existing = byWorkout.get(entry.workout.id);
    const sets = entry.sets.map((set) => ({
      setId: set.id,
      type: set.type,
      weightKg: set.weightKg,
      reps: set.reps,
    }));
    if (existing) {
      existing.sets.push(...sets);
    } else {
      byWorkout.set(entry.workout.id, {
        workoutId: entry.workout.id,
        date: entry.workout.date,
        sets,
      });
    }
  }
  return [...byWorkout.values()].sort(
    (a, b) => a.date.getTime() - b.date.getTime(),
  );
}

async function recomputeOne(tx: Tx, userId: string, exerciseId: string) {
  const sessions = await buildExerciseSessions(tx, userId, exerciseId);
  const records = computePrHistory(sessions);
  await tx.personalRecord.deleteMany({ where: { userId, exerciseId } });
  if (records.length > 0) {
    await tx.personalRecord.createMany({
      data: records.map((record) => ({
        userId,
        exerciseId,
        type: record.type,
        value: record.value,
        reps: record.reps,
        date: record.date,
        isBaseline: record.isBaseline,
        workoutId: record.workoutId,
        setId: record.setId,
      })),
    });
  }
}

export async function recomputePRsForExercises(
  tx: Tx,
  userId: string,
  exerciseIds: string[],
): Promise<void> {
  for (const exerciseId of exerciseIds) {
    await recomputeOne(tx, userId, exerciseId);
  }
}
