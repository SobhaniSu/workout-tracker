// Import pipeline: parse → match → validate → preview; nothing is written
// until the user commits an explicitly confirmed payload. Committed history
// then goes through the same PR replay as everything else.
import { builtInSynonyms } from "@/lib/exercise-synonyms";
import { buildMatcher, type CatalogExercise } from "@/lib/import/matching";
import { parseNotesText } from "@/lib/import/notes-parser";
import {
  detectDuplicates,
  validateParsedWorkout,
} from "@/lib/import/validation";
import { formatDayLabel } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { workoutDayKey, zonedDayKey } from "@/lib/timezone";
import type {
  ImportCommitResultDTO,
  ImportPreviewDTO,
  ImportWorkoutDTO,
} from "@/types/import";
import { recomputePRsForExercises } from "./prs";
import { getOwnerUser } from "./user";

// Dates in notes are the user's calendar days, so everything they're
// compared with is a calendar day too: "today" in the user's zone (the
// server runs in UTC; a 07:30 session in Shanghai is the previous day in
// UTC), live workouts in the user's zone, imported ones by their stored day
// (workoutDayKey).

async function getExistingDates(userId: string, timeZone: string): Promise<Set<string>> {
  const workouts = await prisma.workout.findMany({
    where: { userId, completedAt: { not: null }, deletedAt: null },
    select: { date: true, importBatchId: true },
  });
  return new Set(workouts.map((w) => workoutDayKey(w, timeZone)));
}

export async function prepareImport(text: string, timeZone: string): Promise<ImportPreviewDTO> {
  const user = await getOwnerUser();
  const today = zonedDayKey(new Date(), timeZone);
  const parsed = parseNotesText(text, { today });

  const exercises = await prisma.exercise.findMany({
    where: { deletedAt: null },
    include: { aliases: true },
  });
  const catalog: CatalogExercise[] = exercises.map((exercise) => ({
    id: exercise.id,
    name: exercise.name,
    aliases: exercise.aliases.map((alias) => alias.alias),
    synonyms: builtInSynonyms(exercise.name),
  }));
  const match = buildMatcher(catalog);

  const existingDates = await getExistingDates(user.id, timeZone);
  const { duplicateIndexes, intraDuplicateIndexes, copyIndexes } = detectDuplicates(
    parsed.workouts,
    [...existingDates].map((date) => ({ date, name: "" })),
  );

  const workouts: ImportWorkoutDTO[] = parsed.workouts.map((workout, index) => {
    const issues = [
      ...workout.issues,
      ...validateParsedWorkout(workout, today),
    ];
    if (copyIndexes.has(index)) {
      issues.push("Same as an earlier workout in this import");
    } else if (intraDuplicateIndexes.has(index)) {
      issues.push("Another workout in this import shares this date");
    }
    const exerciseDTOs = workout.exercises.map((exercise, exerciseIndex) => {
      const result = match(exercise.rawName);
      return {
        key: `${index}-${exerciseIndex}`,
        rawName: exercise.rawName,
        exerciseId: result.exerciseId,
        matchedVia: result.exerciseId ? result.via : null,
        suggestion: result.exerciseId ? null : result.suggestion,
        sets: exercise.sets,
        notes: exercise.notes,
        issues: exercise.issues,
      };
    });
    const unresolved = exerciseDTOs.some((e) => e.exerciseId === null);
    const lowConfidence = exerciseDTOs.some((e) =>
      e.sets.some((set) => set.lowConfidence),
    );
    // Copies are duplicates (unticked; tick one to import it anyway). A
    // different session on the same day stays importable, flagged for review.
    const status: ImportWorkoutDTO["status"] =
      duplicateIndexes.has(index) || copyIndexes.has(index)
        ? "duplicate"
        : workout.date === null || issues.length > 0 || unresolved || lowConfidence
          ? "needs-review"
          : "ready";
    return {
      key: String(index),
      date: workout.date,
      rawDate: workout.rawDate,
      name: workout.name,
      location: workout.location,
      durationMin: workout.durationMin,
      status,
      issues,
      exercises: exerciseDTOs,
    };
  });

  return {
    workouts,
    totals: {
      workouts: workouts.length,
      ready: workouts.filter((w) => w.status === "ready").length,
      needsReview: workouts.filter((w) => w.status === "needs-review").length,
      duplicates: workouts.filter((w) => w.status === "duplicate").length,
      sets: workouts.reduce(
        (sum, w) => sum + w.exercises.reduce((s, e) => s + e.sets.length, 0),
        0,
      ),
    },
    unmatchedLines: parsed.unmatchedLines,
  };
}

// ── Commit ────────────────────────────────────────────────────────────

export type CommitWorkout = {
  date: string;
  name: string;
  location?: string | null;
  durationMin?: number | null;
  /** Import even though a workout already exists on this date. */
  force: boolean;
  exercises: {
    resolution:
      | { kind: "existing"; exerciseId: string }
      | { kind: "create"; name: string }
      | { kind: "skip" };
    notes?: string | null;
    sets: { type: "WORKING" | "WARMUP"; weightKg: number | null; reps: number }[];
  }[];
};

export async function commitImport(
  workouts: CommitWorkout[],
  timeZone: string,
  learnAliases: { alias: string; exerciseId: string }[] = [],
): Promise<ImportCommitResultDTO> {
  const user = await getOwnerUser();
  // One batch id per run: transparent in exports, reversible via undo.
  const batchId = `import-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  // Dates that had a workout before this run. Two sessions on one day inside
  // the import are allowed (the preview flags them for review), so dates
  // created by this run are not added here.
  const existingDates = await getExistingDates(user.id, timeZone);
  const affectedExerciseIds = new Set<string>();
  const createdByName = new Map<string, string>();
  let created = 0;
  let skipped = 0;
  let exercisesCreated = 0;

  async function resolveExerciseId(
    resolution: CommitWorkout["exercises"][number]["resolution"],
  ): Promise<string | null> {
    if (resolution.kind === "skip") return null;
    if (resolution.kind === "existing") {
      const exists = await prisma.exercise.findFirst({
        where: { id: resolution.exerciseId, deletedAt: null },
        select: { id: true },
      });
      if (!exists) throw new Error("Selected exercise no longer exists.");
      return exists.id;
    }
    const name = resolution.name.trim();
    const cached = createdByName.get(name.toLowerCase());
    if (cached) return cached;
    const existing = await prisma.exercise.findFirst({
      where: { name, deletedAt: null },
      select: { id: true },
    });
    if (existing) {
      createdByName.set(name.toLowerCase(), existing.id);
      return existing.id;
    }
    const exercise = await prisma.exercise.create({
      data: { name, category: "STRENGTH", isCustom: true },
    });
    exercisesCreated += 1;
    createdByName.set(name.toLowerCase(), exercise.id);
    return exercise.id;
  }

  for (const workout of workouts) {
    // Never overwrite existing data without explicit confirmation.
    if (existingDates.has(workout.date) && !workout.force) {
      skipped += 1;
      continue;
    }

    const entries: {
      exerciseId: string;
      notes: string | null;
      sets: CommitWorkout["exercises"][number]["sets"];
    }[] = [];
    for (const exercise of workout.exercises) {
      const exerciseId = await resolveExerciseId(exercise.resolution);
      if (exerciseId === null || exercise.sets.length === 0) continue;
      entries.push({ exerciseId, notes: exercise.notes || null, sets: exercise.sets });
      affectedExerciseIds.add(exerciseId);
    }
    if (entries.length === 0) {
      skipped += 1;
      continue;
    }

    // Noon UTC of the calendar day ("Z": never the runtime's zone) — the
    // same day anywhere from UTC−11 to UTC+11.
    const date = new Date(`${workout.date}T12:00:00Z`);
    await prisma.workout.create({
      data: {
        userId: user.id,
        name: workout.name,
        location: workout.location || null,
        durationMin: workout.durationMin ?? null,
        date,
        completedAt: date,
        importBatchId: batchId,
        exercises: {
          create: entries.map((entry, order) => ({
            exerciseId: entry.exerciseId,
            order,
            notes: entry.notes,
            sets: {
              create: entry.sets.map((set, setOrder) => ({
                order: setOrder,
                type: set.type,
                weightKg: set.weightKg,
                reps: set.reps,
                completedAt: date,
              })),
            },
          })),
        },
      },
    });
    created += 1;
  }

  // Replay PR history once, after all workouts landed.
  await prisma.$transaction(
    async (tx) => {
      await recomputePRsForExercises(tx, user.id, [...affectedExerciseIds]);
    },
    { timeout: 120_000 },
  );

  // Remember name mappings ("Bankdrücken" → Barbell Bench Press) so the
  // next import matches them automatically. Existing aliases are left as
  // they are; only live exercises can receive one.
  let aliasesLearned = 0;
  if (learnAliases.length > 0) {
    const liveIds = new Set(
      (
        await prisma.exercise.findMany({
          where: {
            id: { in: [...new Set(learnAliases.map((a) => a.exerciseId))] },
            deletedAt: null,
          },
          select: { id: true },
        })
      ).map((exercise) => exercise.id),
    );
    const result = await prisma.exerciseAlias.createMany({
      data: learnAliases.filter((a) => liveIds.has(a.exerciseId)),
      skipDuplicates: true,
    });
    aliasesLearned = result.count;
  }

  return { created, skipped, exercisesCreated, aliasesLearned, batchId };
}

// ── Batch management: transparency + reversibility ────────────────────

export type ImportBatchDTO = {
  batchId: string;
  workouts: number;
  firstDate: string;
  lastDate: string;
  importedAt: string;
  /** "Today", "Sat 12 Dec" — when the import ran, in the user's zone. */
  importedLabel: string;
};

export async function getImportBatches(timeZone: string): Promise<ImportBatchDTO[]> {
  const now = new Date();
  const user = await getOwnerUser();
  const rows = await prisma.workout.findMany({
    where: { userId: user.id, importBatchId: { not: null }, deletedAt: null },
    select: { importBatchId: true, date: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  const byBatch = new Map<string, ImportBatchDTO>();
  for (const row of rows) {
    const id = row.importBatchId!;
    const existing = byBatch.get(id);
    const date = workoutDayKey(row, timeZone);
    if (!existing) {
      byBatch.set(id, {
        batchId: id,
        workouts: 1,
        firstDate: date,
        lastDate: date,
        importedAt: row.createdAt.toISOString(),
        importedLabel: formatDayLabel(row.createdAt.toISOString(), now, timeZone),
      });
    } else {
      existing.workouts += 1;
      if (date < existing.firstDate) existing.firstDate = date;
      if (date > existing.lastDate) existing.lastDate = date;
    }
  }
  return [...byBatch.values()];
}

/**
 * Migration rollback: hard-deletes the batch's workouts (they came from the
 * importer, the source text still exists) and replays PR history without
 * them. Exercises created during the import are kept — they're harmless and
 * may be referenced elsewhere.
 */
export async function undoImportBatch(batchId: string): Promise<number> {
  const user = await getOwnerUser();
  const workouts = await prisma.workout.findMany({
    where: { userId: user.id, importBatchId: batchId, deletedAt: null },
    select: { id: true, exercises: { select: { exerciseId: true } } },
  });
  if (workouts.length === 0) return 0;
  const affected = new Set(
    workouts.flatMap((w) => w.exercises.map((e) => e.exerciseId)),
  );
  await prisma.workout.deleteMany({
    where: { userId: user.id, importBatchId: batchId },
  });
  await prisma.$transaction(
    async (tx) => {
      await recomputePRsForExercises(tx, user.id, [...affected]);
    },
    { timeout: 120_000 },
  );
  return workouts.length;
}
