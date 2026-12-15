// Workout session lifecycle and logging mutations. Every function persists
// immediately — the active workout is always fully recoverable from the DB.
import { formatDayLabel } from "@/lib/dates";
import { setVolumeKg } from "@/lib/formulas";
import { DEFAULT_REPS } from "@/lib/prefill-core";
import { pickNextUp, ROTATION_WINDOW_DAYS } from "@/lib/next-up";
import { prisma } from "@/lib/prisma";
import type {
  ActiveWorkoutDTO,
  EntryDTO,
  HistoryItemDTO,
  NextUpDTO,
  WorkoutDetailDTO,
  SetDTO,
  StartSourceDTO,
  WorkoutSummaryDTO,
} from "@/types/workout";
import type { PersonalRecordType, Prisma, SetType } from "@prisma/client";
import { applyRecommendationToPlan } from "@/lib/prefill-core";
import { recommendNextSession } from "@/lib/analytics/recommendation";
import { checkExerciseGoals } from "./goals";
import {
  getEntryContext,
  getExercisePlan,
  getLastSession,
  getRecentMeasuredSessions,
  toLastSessionDTO,
} from "./prefill";
import { recomputePRsForExercises } from "./prs";
import { getOwnerUser } from "./user";

const workoutInclude = {
  exercises: {
    orderBy: { order: "asc" },
    include: {
      exercise: { select: { id: true, name: true, equipment: true } },
      sets: { orderBy: { order: "asc" } },
    },
  },
} satisfies Prisma.WorkoutInclude;

type WorkoutWithEntries = Prisma.WorkoutGetPayload<{
  include: typeof workoutInclude;
}>;
type EntryWithSets = WorkoutWithEntries["exercises"][number];

// ── DTO mapping ───────────────────────────────────────────────────────

function toSetDTO(set: EntryWithSets["sets"][number]): SetDTO {
  return {
    id: set.id,
    order: set.order,
    type: set.type,
    reps: set.reps,
    weightKg: set.weightKg,
    rpe: set.rpe,
    notes: set.notes,
    completed: set.completedAt !== null,
  };
}

async function toEntryDTO(
  userId: string,
  workoutId: string,
  entry: EntryWithSets,
): Promise<EntryDTO> {
  const { lastSession, recommendation } = await getEntryContext(
    userId,
    entry.exercise.id,
    { excludeWorkoutId: workoutId },
  );
  return {
    id: entry.id,
    order: entry.order,
    supersetGroup: entry.supersetGroup,
    notes: entry.notes,
    exercise: entry.exercise,
    sets: entry.sets.map(toSetDTO),
    lastSession: toLastSessionDTO(lastSession),
    recommendation,
  };
}

async function toWorkoutDTO(
  userId: string,
  workout: WorkoutWithEntries,
): Promise<ActiveWorkoutDTO> {
  const entries = await Promise.all(
    workout.exercises.map((entry) => toEntryDTO(userId, workout.id, entry)),
  );
  return {
    id: workout.id,
    name: workout.name,
    location: workout.location,
    startedAt: workout.date.toISOString(),
    notes: workout.notes,
    completed: workout.completedAt !== null,
    durationMin: workout.durationMin,
    entries,
  };
}

// ── Guards ────────────────────────────────────────────────────────────

async function findActive(userId: string) {
  return prisma.workout.findFirst({
    where: { userId, completedAt: null, deletedAt: null },
    orderBy: { date: "desc" },
  });
}

async function requireWorkout(workoutId: string, userId: string) {
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId, userId, deletedAt: null },
  });
  if (!workout) throw new Error("Workout not found.");
  return workout;
}

async function requireEntry(entryId: string, userId: string) {
  const entry = await prisma.workoutExercise.findFirst({
    where: { id: entryId, workout: { userId, deletedAt: null } },
    include: {
      exercise: { select: { id: true, name: true, equipment: true } },
      sets: { orderBy: { order: "asc" } },
    },
  });
  if (!entry) throw new Error("Exercise entry not found.");
  return entry;
}

async function requireSet(setId: string, userId: string) {
  const set = await prisma.workoutSet.findFirst({
    where: { id: setId, workoutExercise: { workout: { userId, deletedAt: null } } },
  });
  if (!set) throw new Error("Set not found.");
  return set;
}

async function assertNoActiveWorkout(userId: string) {
  if (await findActive(userId)) {
    throw new Error("A workout is already in progress. Finish or discard it first.");
  }
}

// ── Reads ─────────────────────────────────────────────────────────────

export async function getActiveWorkout(): Promise<ActiveWorkoutDTO | null> {
  const user = await getOwnerUser();
  const active = await findActive(user.id);
  if (!active) return null;
  const workout = await prisma.workout.findUniqueOrThrow({
    where: { id: active.id },
    include: workoutInclude,
  });
  return toWorkoutDTO(user.id, workout);
}

/** Full logging payload for any workout the user owns (edit mode uses this). */
export async function getWorkoutForLogging(
  workoutId: string,
): Promise<ActiveWorkoutDTO | null> {
  const user = await getOwnerUser();
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId, userId: user.id, deletedAt: null },
    include: workoutInclude,
  });
  if (!workout) return null;
  return toWorkoutDTO(user.id, workout);
}

function toStartSourceDTO(
  workout: Prisma.WorkoutGetPayload<{
    include: {
      exercises: {
        include: {
          exercise: { select: { name: true } };
          sets: { select: { id: true } };
        };
      };
    };
  }>,
  now: Date,
  timeZone: string,
): StartSourceDTO {
  return {
    id: workout.id,
    name: workout.name,
    date: workout.date.toISOString(),
    dateLabel: formatDayLabel(workout.date.toISOString(), now, timeZone),
    exerciseNames: workout.exercises.map((entry) => entry.exercise.name),
    setCount: workout.exercises.reduce((sum, entry) => sum + entry.sets.length, 0),
  };
}

/** Everything the start-workout sheet needs, in one query batch. */
export async function getStartSources(timeZone: string) {
  const now = new Date();
  const user = await getOwnerUser();
  const [active, recentWorkouts, templates] = await Promise.all([
    findActive(user.id),
    prisma.workout.findMany({
      where: { userId: user.id, completedAt: { not: null }, deletedAt: null },
      orderBy: { date: "desc" },
      take: 4,
      include: {
        exercises: {
          orderBy: { order: "asc" },
          include: {
            exercise: { select: { name: true } },
            sets: { select: { id: true } },
          },
        },
      },
    }),
    prisma.template.findMany({
      where: { userId: user.id, deletedAt: null, archivedAt: null },
      orderBy: { updatedAt: "desc" },
      include: { exercises: { select: { id: true } } },
    }),
  ]);

  return {
    active: active ? { id: active.id, name: active.name } : null,
    lastWorkout: recentWorkouts[0] ? toStartSourceDTO(recentWorkouts[0], now, timeZone) : null,
    recents: recentWorkouts.slice(1).map((workout) => toStartSourceDTO(workout, now, timeZone)),
    templates: templates.map((template) => ({
      id: template.id,
      name: template.name,
      exerciseCount: template.exercises.length,
    })),
  };
}

/**
 * A finished workout's read-only page: sets with the records they hold, and
 * for each exercise its session strictly before this workout — so an old
 * workout compares with what came before it, not with today.
 */
export async function getWorkoutDetail(workoutId: string): Promise<WorkoutDetailDTO | null> {
  const user = await getOwnerUser();
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId, userId: user.id, deletedAt: null },
    include: {
      exercises: {
        orderBy: { order: "asc" },
        include: {
          exercise: { select: { id: true, name: true } },
          sets: { orderBy: { order: "asc" } },
        },
      },
      records: { where: { isBaseline: false }, select: { setId: true, type: true } },
    },
  });
  if (!workout) return null;

  const recordsBySet = new Map<string, PersonalRecordType[]>();
  for (const record of workout.records) {
    if (!record.setId) continue;
    recordsBySet.set(record.setId, [...(recordsBySet.get(record.setId) ?? []), record.type]);
  }

  const previous = await Promise.all(
    workout.exercises.map((entry) =>
      prisma.workoutExercise.findFirst({
        where: {
          exerciseId: entry.exerciseId,
          workout: {
            userId: user.id,
            completedAt: { not: null },
            deletedAt: null,
            date: { lt: workout.date },
          },
        },
        orderBy: { workout: { date: "desc" } },
        select: {
          workout: { select: { date: true } },
          sets: { orderBy: { order: "asc" }, select: { type: true, weightKg: true, reps: true } },
        },
      }),
    ),
  );

  return {
    id: workout.id,
    name: workout.name,
    location: workout.location,
    notes: workout.notes,
    date: workout.date.toISOString(),
    completed: workout.completedAt !== null,
    durationMin: workout.durationMin,
    entries: workout.exercises.map((entry, index) => {
      const before = previous[index];
      return {
        id: entry.id,
        exercise: entry.exercise,
        notes: entry.notes,
        supersetGroup: entry.supersetGroup,
        sets: entry.sets.map((set) => ({
          id: set.id,
          type: set.type,
          weightKg: set.weightKg,
          reps: set.reps,
          rpe: set.rpe,
          records: recordsBySet.get(set.id) ?? [],
        })),
        previous:
          before && before.sets.length > 0
            ? { date: before.workout.date.toISOString(), sets: before.sets }
            : null,
      };
    }),
  };
}

/** The split due next in the user's rotation, for the Today screen's start card. */
export async function getNextUp(now: Date = new Date()): Promise<NextUpDTO | null> {
  const user = await getOwnerUser();
  const recent = await prisma.workout.findMany({
    where: {
      userId: user.id,
      completedAt: { not: null },
      deletedAt: null,
      date: { gte: new Date(now.getTime() - ROTATION_WINDOW_DAYS * 24 * 60 * 60 * 1000) },
    },
    select: {
      id: true,
      name: true,
      date: true,
      durationMin: true,
      _count: { select: { exercises: true } },
    },
  });
  const next = pickNextUp(recent, now);
  return next
    ? {
        workoutId: next.id,
        name: next.name,
        date: next.date.toISOString(),
        durationMin: next.durationMin,
        exerciseCount: next._count.exercises,
      }
    : null;
}

/** Completed workouts, newest first, with display aggregates. */
export async function getWorkoutHistory(limit?: number): Promise<HistoryItemDTO[]> {
  const user = await getOwnerUser();
  const workouts = await prisma.workout.findMany({
    where: { userId: user.id, completedAt: { not: null }, deletedAt: null },
    orderBy: { date: "desc" },
    ...(limit ? { take: limit } : {}),
    include: {
      exercises: { include: { sets: true } },
      records: { select: { id: true }, where: { isBaseline: false } },
    },
  });
  return workouts.map((workout) => {
    const sets = workout.exercises.flatMap((entry) => entry.sets);
    return {
      id: workout.id,
      name: workout.name,
      location: workout.location,
      date: workout.date.toISOString(),
      durationMin: workout.durationMin,
      exerciseCount: workout.exercises.length,
      setCount: sets.length,
      volumeKg: Math.round(
        sets
          .filter((set) => set.type !== "WARMUP")
          .reduce((sum, set) => sum + setVolumeKg(set.weightKg, set.reps), 0),
      ),
      prCount: workout.records.length,
    };
  });
}

// ── Starting a workout ────────────────────────────────────────────────

/** `timeZone`: the user's zone, so a 7 am Monday start isn't named after Sunday (UTC). */
export async function startEmptyWorkout(timeZone?: string): Promise<string> {
  const user = await getOwnerUser();
  await assertNoActiveWorkout(user.id);
  const now = new Date();
  const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone }).format(now);
  const workout = await prisma.workout.create({
    data: { userId: user.id, date: now, name: `${weekday} workout` },
  });
  return workout.id;
}

export async function startWorkoutFromWorkout(sourceId: string): Promise<string> {
  const user = await getOwnerUser();
  await assertNoActiveWorkout(user.id);
  const source = await prisma.workout.findFirst({
    where: { id: sourceId, userId: user.id, deletedAt: null, completedAt: { not: null } },
    include: workoutInclude,
  });
  if (!source) throw new Error("Workout to repeat was not found.");

  // Structure comes from the repeated workout; values come from the
  // recommendation engine so "repeat" still progresses.
  const entryData = await Promise.all(
    source.exercises.map(async (entry) => {
      const recommendation = recommendNextSession(
        await getRecentMeasuredSessions(user.id, entry.exercise.id),
      );
      const sets = applyRecommendationToPlan(
        entry.sets.map((set) => ({
          type: set.type,
          weightKg: set.weightKg,
          reps: set.reps,
        })),
        recommendation,
      );
      return {
        exerciseId: entry.exercise.id,
        order: entry.order,
        supersetGroup: entry.supersetGroup,
        sets: {
          create: sets.map((set, index) => ({
            order: index,
            type: set.type,
            reps: set.reps,
            weightKg: set.weightKg,
          })),
        },
      };
    }),
  );

  const workout = await prisma.workout.create({
    data: {
      userId: user.id,
      date: new Date(),
      name: source.name,
      exercises: { create: entryData },
    },
  });
  return workout.id;
}

export async function startWorkoutFromTemplate(templateId: string): Promise<string> {
  const user = await getOwnerUser();
  await assertNoActiveWorkout(user.id);
  const template = await prisma.template.findFirst({
    where: { id: templateId, userId: user.id, deletedAt: null },
    include: {
      exercises: {
        orderBy: { order: "asc" },
        include: { sets: { orderBy: { order: "asc" } } },
      },
    },
  });
  if (!template) throw new Error("Template not found.");

  const entryData: Prisma.WorkoutExerciseCreateWithoutWorkoutInput[] = [];
  for (const templateEntry of template.exercises) {
    const { plannedSets, lastSession } = await getExercisePlan(
      user.id,
      templateEntry.exerciseId,
    );
    const sets =
      templateEntry.sets.length > 0
        ? templateEntry.sets.map((templateSet, index) => {
            const fallback =
              lastSession?.sets[index] ??
              plannedSets[Math.min(index, plannedSets.length - 1)];
            return {
              type: templateSet.type,
              weightKg: templateSet.targetWeightKg ?? fallback?.weightKg ?? null,
              reps: templateSet.targetReps ?? fallback?.reps ?? DEFAULT_REPS,
            };
          })
        : plannedSets;
    entryData.push({
      exercise: { connect: { id: templateEntry.exerciseId } },
      order: templateEntry.order,
      supersetGroup: templateEntry.supersetGroup,
      notes: templateEntry.notes,
      sets: {
        create: sets.map((set, index) => ({
          order: index,
          type: set.type,
          reps: set.reps,
          weightKg: set.weightKg,
        })),
      },
    });
  }

  const workout = await prisma.workout.create({
    data: {
      userId: user.id,
      date: new Date(),
      name: template.name,
      exercises: { create: entryData },
    },
  });
  return workout.id;
}

// ── Entry mutations ───────────────────────────────────────────────────

export async function addExerciseToWorkout(
  workoutId: string,
  exerciseId: string,
): Promise<EntryDTO> {
  const user = await getOwnerUser();
  await requireWorkout(workoutId, user.id);
  const exercise = await prisma.exercise.findFirst({
    where: { id: exerciseId, deletedAt: null },
  });
  if (!exercise) throw new Error("Exercise not found.");

  const { plannedSets } = await getExercisePlan(user.id, exerciseId);
  const maxOrder = await prisma.workoutExercise.aggregate({
    where: { workoutId },
    _max: { order: true },
  });

  const entry = await prisma.workoutExercise.create({
    data: {
      workoutId,
      exerciseId,
      order: (maxOrder._max.order ?? -1) + 1,
      sets: {
        create: plannedSets.map((set, index) => ({
          order: index,
          type: set.type,
          reps: set.reps,
          weightKg: set.weightKg,
        })),
      },
    },
    include: {
      exercise: { select: { id: true, name: true, equipment: true } },
      sets: { orderBy: { order: "asc" } },
    },
  });
  return toEntryDTO(user.id, workoutId, entry);
}

/**
 * Swap an entry's exercise in place: order, superset grouping, and set count
 * are inherited; unlogged values re-prefill from the new exercise's history
 * where it exists. Blocked once sets are logged — performed sets must stay
 * attributed to the exercise they were performed on.
 */
export async function replaceExerciseInEntry(
  entryId: string,
  newExerciseId: string,
): Promise<EntryDTO> {
  const user = await getOwnerUser();
  const entry = await requireEntry(entryId, user.id);
  if (entry.exercise.id === newExerciseId) {
    throw new Error("That is already the selected exercise.");
  }
  if (entry.sets.some((set) => set.completedAt !== null)) {
    throw new Error(
      "This exercise has logged sets. Add the new exercise separately instead.",
    );
  }
  const newExercise = await prisma.exercise.findFirst({
    where: { id: newExerciseId, deletedAt: null },
  });
  if (!newExercise) throw new Error("Exercise not found.");

  const lastSession = await getLastSession(user.id, newExerciseId, {
    excludeWorkoutId: entry.workoutId,
  });
  const replacedNote = `Replaced ${entry.exercise.name}`;
  const notes = entry.notes ? `${entry.notes}\n${replacedNote}` : replacedNote;

  await prisma.$transaction([
    prisma.workoutExercise.update({
      where: { id: entryId },
      data: { exerciseId: newExerciseId, notes },
    }),
    ...entry.sets.map((set, index) => {
      const source = lastSession?.sets[index];
      return prisma.workoutSet.update({
        where: { id: set.id },
        data: source
          ? { weightKg: source.weightKg, reps: source.reps, type: source.type }
          : {},
      });
    }),
  ]);

  const updated = await requireEntry(entryId, user.id);
  return toEntryDTO(user.id, updated.workoutId, updated);
}

export async function removeEntry(entryId: string): Promise<void> {
  const user = await getOwnerUser();
  const entry = await requireEntry(entryId, user.id);
  await prisma.workoutExercise.delete({ where: { id: entry.id } });
}

export async function updateEntryNotes(
  entryId: string,
  notes: string | null,
): Promise<void> {
  const user = await getOwnerUser();
  const entry = await requireEntry(entryId, user.id);
  await prisma.workoutExercise.update({
    where: { id: entry.id },
    data: { notes },
  });
}

export async function supersetWithNext(entryId: string): Promise<number> {
  const user = await getOwnerUser();
  const entry = await requireEntry(entryId, user.id);
  const siblings = await prisma.workoutExercise.findMany({
    where: { workoutId: entry.workoutId },
    orderBy: { order: "asc" },
  });
  const next = siblings.find((sibling) => sibling.order > entry.order);
  if (!next) throw new Error("No following exercise to superset with.");
  const maxGroup = siblings.reduce(
    (max, sibling) => Math.max(max, sibling.supersetGroup ?? 0),
    0,
  );
  const group = maxGroup + 1;
  await prisma.$transaction([
    prisma.workoutExercise.update({ where: { id: entry.id }, data: { supersetGroup: group } }),
    prisma.workoutExercise.update({ where: { id: next.id }, data: { supersetGroup: group } }),
  ]);
  return group;
}

export async function clearSuperset(entryId: string): Promise<void> {
  const user = await getOwnerUser();
  const entry = await requireEntry(entryId, user.id);
  if (entry.supersetGroup === null) return;
  const group = entry.supersetGroup;
  await prisma.workoutExercise.update({
    where: { id: entry.id },
    data: { supersetGroup: null },
  });
  const remaining = await prisma.workoutExercise.findMany({
    where: { workoutId: entry.workoutId, supersetGroup: group },
  });
  if (remaining.length === 1) {
    await prisma.workoutExercise.update({
      where: { id: remaining[0].id },
      data: { supersetGroup: null },
    });
  }
}

// ── Set mutations ─────────────────────────────────────────────────────

export type SetValues = {
  type?: SetType;
  weightKg?: number | null;
  reps?: number;
  rpe?: number | null;
  notes?: string | null;
};

export async function addSet(
  entryId: string,
  values: { type: SetType; weightKg: number | null; reps: number },
): Promise<SetDTO> {
  const user = await getOwnerUser();
  const entry = await requireEntry(entryId, user.id);
  const maxOrder = entry.sets.reduce((max, set) => Math.max(max, set.order), -1);
  const set = await prisma.workoutSet.create({
    data: {
      workoutExerciseId: entry.id,
      order: maxOrder + 1,
      type: values.type,
      weightKg: values.weightKg,
      reps: values.reps,
    },
  });
  return toSetDTO(set);
}

export async function updateSet(setId: string, values: SetValues): Promise<void> {
  const user = await getOwnerUser();
  const set = await requireSet(setId, user.id);
  await prisma.workoutSet.update({ where: { id: set.id }, data: values });
}

/** Marks a set done, persisting its final values atomically with the completion. */
export async function logSet(
  setId: string,
  values: { weightKg: number | null; reps: number },
): Promise<void> {
  const user = await getOwnerUser();
  const set = await requireSet(setId, user.id);
  await prisma.workoutSet.update({
    where: { id: set.id },
    data: { weightKg: values.weightKg, reps: values.reps, completedAt: new Date() },
  });
}

export async function deleteSet(setId: string): Promise<void> {
  const user = await getOwnerUser();
  const set = await requireSet(setId, user.id);
  await prisma.workoutSet.delete({ where: { id: set.id } });
}

// ── Workout meta ──────────────────────────────────────────────────────

export async function renameWorkout(workoutId: string, name: string): Promise<void> {
  const user = await getOwnerUser();
  await requireWorkout(workoutId, user.id);
  await prisma.workout.update({ where: { id: workoutId }, data: { name } });
}

/** Set or clear (null) where a workout took place. */
export async function setWorkoutLocation(
  workoutId: string,
  location: string | null,
): Promise<void> {
  const user = await getOwnerUser();
  await requireWorkout(workoutId, user.id);
  await prisma.workout.update({ where: { id: workoutId }, data: { location } });
}

/**
 * Finish (or re-save after editing): remove planned sets and empty entries so
 * the record holds only performed facts, then recompute PRs and check goals —
 * all in one transaction. On the first completion, completedAt and duration
 * are stamped; edit-saves keep the original timestamps.
 */
export async function finishWorkout(workoutId: string): Promise<WorkoutSummaryDTO> {
  const user = await getOwnerUser();
  const workout = await requireWorkout(workoutId, user.id);

  const core = await prisma.$transaction(async (tx) => {
    await tx.workoutSet.deleteMany({
      where: { workoutExercise: { workoutId }, completedAt: null },
    });
    await tx.workoutExercise.deleteMany({
      where: { workoutId, sets: { none: {} } },
    });

    const isFirstCompletion = workout.completedAt === null;
    const now = new Date();
    const durationMin = isFirstCompletion
      ? Math.min(
          600,
          Math.max(1, Math.round((now.getTime() - workout.date.getTime()) / 60000)),
        )
      : workout.durationMin;

    const updated = await tx.workout.update({
      where: { id: workoutId },
      data: isFirstCompletion ? { completedAt: now, durationMin } : {},
      include: workoutInclude,
    });
    if (updated.exercises.length === 0) {
      // Throwing rolls the transaction back — nothing was deleted.
      throw new Error("Log at least one set before finishing, or discard the workout.");
    }

    const exerciseIds = [
      ...new Set(updated.exercises.map((entry) => entry.exercise.id)),
    ];
    await recomputePRsForExercises(tx, user.id, exerciseIds);
    const workoutRecords = await tx.personalRecord.findMany({
      where: { workoutId },
      include: { exercise: { select: { name: true } } },
      orderBy: { value: "desc" },
    });
    const prs = workoutRecords.filter((pr) => !pr.isBaseline);
    const baselineCount = new Set(
      workoutRecords
        .filter((pr) => pr.isBaseline)
        .map((pr) => pr.exerciseId),
    ).size;
    const completedGoals = await checkExerciseGoals(tx, user.id);

    const allSets = updated.exercises.flatMap((entry) => entry.sets);
    const totalVolumeKg = allSets
      .filter((set) => set.type !== "WARMUP")
      .reduce((sum, set) => sum + setVolumeKg(set.weightKg, set.reps), 0);

    return {
      id: updated.id,
      name: updated.name,
      durationMin: durationMin ?? 0,
      exerciseCount: updated.exercises.length,
      totalSets: allSets.length,
      totalVolumeKg: Math.round(totalVolumeKg),
      prs: prs.map((pr) => ({
        exerciseName: pr.exercise.name,
        type: pr.type,
        value: pr.value,
        reps: pr.reps,
      })),
      baselineCount,
      completedGoals,
      exerciseRefs: updated.exercises
        .slice(0, 3)
        .map((entry) => ({ id: entry.exercise.id, name: entry.exercise.name })),
    };
  });

  // Close the loop after commit: what the engine suggests next, now that
  // this session is part of history. (Post-tx so reads see committed data.)
  const { exerciseRefs, ...summary } = core;
  const nextRecommendations: WorkoutSummaryDTO["nextRecommendations"] = [];
  for (const ref of exerciseRefs) {
    const recommendation = recommendNextSession(
      await getRecentMeasuredSessions(user.id, ref.id),
    );
    if (recommendation) {
      nextRecommendations.push({
        exerciseName: ref.name,
        action: recommendation.action,
        targetWeightKg: recommendation.targetWeightKg,
        targetReps: recommendation.targetReps,
      });
    }
  }
  return { ...summary, nextRecommendations };
}

/** Soft-delete a completed workout and heal PR history without it. */
export async function deleteCompletedWorkout(workoutId: string): Promise<void> {
  const user = await getOwnerUser();
  const workout = await requireWorkout(workoutId, user.id);
  if (workout.completedAt === null) {
    throw new Error("Active workouts are discarded, not deleted.");
  }
  const entries = await prisma.workoutExercise.findMany({
    where: { workoutId },
    select: { exerciseId: true },
  });
  await prisma.$transaction(async (tx) => {
    await tx.workout.update({
      where: { id: workoutId },
      data: { deletedAt: new Date() },
    });
    await recomputePRsForExercises(tx, user.id, [
      ...new Set(entries.map((entry) => entry.exerciseId)),
    ]);
  });
}

/** Discard an in-progress workout: soft delete, recoverable, never a PR source. */
export async function discardWorkout(workoutId: string): Promise<void> {
  const user = await getOwnerUser();
  const workout = await requireWorkout(workoutId, user.id);
  if (workout.completedAt !== null) {
    throw new Error("Completed workouts are deleted from their detail page.");
  }
  await prisma.workout.update({
    where: { id: workoutId },
    data: { deletedAt: new Date() },
  });
}
