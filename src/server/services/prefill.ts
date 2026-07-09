// Prefill service: fetches exercise history and delegates value decisions to
// the pure functions in lib — structure from prefill-core, values from the
// recommendation engine. This is the single source of truth for planned sets.
import {
  recommendNextSession,
  type Recommendation,
} from "@/lib/analytics/recommendation";
import { measureSessions } from "@/lib/analytics/session-metrics";
import type { MeasuredSession } from "@/lib/analytics/types";
import {
  applyRecommendationToPlan,
  buildPlannedSets,
  type PrefillSet,
} from "@/lib/prefill-core";
import { prisma } from "@/lib/prisma";
import type { LastSessionDTO } from "@/types/workout";

export type LastSession = { date: Date; sets: PrefillSet[] };

/** The exercise's most recent completed session (all sets, in order). */
export async function getLastSession(
  userId: string,
  exerciseId: string,
  options?: { excludeWorkoutId?: string },
): Promise<LastSession | null> {
  const entry = await prisma.workoutExercise.findFirst({
    where: {
      exerciseId,
      workout: {
        userId,
        completedAt: { not: null },
        deletedAt: null,
        ...(options?.excludeWorkoutId ? { id: { not: options.excludeWorkoutId } } : {}),
      },
    },
    orderBy: { workout: { date: "desc" } },
    include: {
      sets: { orderBy: { order: "asc" } },
      workout: { select: { date: true } },
    },
  });
  if (!entry || entry.sets.length === 0) return null;
  return {
    date: entry.workout.date,
    sets: entry.sets.map((set) => ({
      type: set.type,
      weightKg: set.weightKg,
      reps: set.reps,
    })),
  };
}

/** The most recent completed working set for this exercise, any session. */
export async function getLastWorkingSet(
  userId: string,
  exerciseId: string,
): Promise<PrefillSet | null> {
  const set = await prisma.workoutSet.findFirst({
    where: {
      type: "WORKING",
      completedAt: { not: null },
      workoutExercise: {
        exerciseId,
        workout: { userId, completedAt: { not: null }, deletedAt: null },
      },
    },
    orderBy: { completedAt: "desc" },
  });
  if (!set) return null;
  return { type: set.type, weightKg: set.weightKg, reps: set.reps };
}

/** Recent completed sessions, chronological, for the recommendation engine. */
export async function getRecentMeasuredSessions(
  userId: string,
  exerciseId: string,
  options?: { excludeWorkoutId?: string; limit?: number },
): Promise<MeasuredSession[]> {
  const limit = options?.limit ?? 4;
  const entries = await prisma.workoutExercise.findMany({
    where: {
      exerciseId,
      workout: {
        userId,
        completedAt: { not: null },
        deletedAt: null,
        ...(options?.excludeWorkoutId
          ? { id: { not: options.excludeWorkoutId } }
          : {}),
      },
    },
    orderBy: { workout: { date: "desc" } },
    take: limit,
    include: {
      sets: { where: { completedAt: { not: null } }, orderBy: { order: "asc" } },
      workout: { select: { date: true } },
    },
  });
  return measureSessions(
    entries
      .filter((entry) => entry.sets.length > 0)
      .reverse()
      .map((entry) => ({
        date: entry.workout.date,
        sets: entry.sets.map((set) => ({
          type: set.type,
          weightKg: set.weightKg,
          reps: set.reps,
        })),
      })),
  );
}

/**
 * Everything an exercise entry needs: structural plan from the last session,
 * transformed by the recommendation engine.
 */
export async function getExercisePlan(userId: string, exerciseId: string) {
  const lastSession = await getLastSession(userId, exerciseId);
  const lastWorkingSet = lastSession
    ? null // buildPlannedSets won't need it when a session exists
    : await getLastWorkingSet(userId, exerciseId);
  const base = buildPlannedSets({
    lastSessionSets: lastSession?.sets ?? [],
    lastWorkingSet,
  });
  const recommendation = lastSession
    ? recommendNextSession(await getRecentMeasuredSessions(userId, exerciseId))
    : null;
  return {
    plannedSets: applyRecommendationToPlan(base, recommendation),
    lastSession,
    recommendation,
  };
}

/** Context shown on a logger entry: last session + why the plan is what it is. */
export async function getEntryContext(
  userId: string,
  exerciseId: string,
  options?: { excludeWorkoutId?: string },
): Promise<{ lastSession: LastSession | null; recommendation: Recommendation | null }> {
  const lastSession = await getLastSession(userId, exerciseId, options);
  if (!lastSession) return { lastSession: null, recommendation: null };
  const sessions = await getRecentMeasuredSessions(userId, exerciseId, options);
  return { lastSession, recommendation: recommendNextSession(sessions) };
}

export function toLastSessionDTO(lastSession: LastSession | null): LastSessionDTO {
  if (!lastSession) return null;
  return {
    date: lastSession.date.toISOString(),
    sets: lastSession.sets.map((set) => ({
      type: set.type,
      weightKg: set.weightKg,
      reps: set.reps,
    })),
  };
}
