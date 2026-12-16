// Restore a JSON export archive into a fresh database:
//   npm run db:restore -- <path-to-export.json>
//
// This is the production migration vehicle (SQLite → Postgres) and the
// disaster-recovery path. It resolves everything by name (the archive
// contains no ids), replays PR history, and finishes with the integrity
// audit — a restore that can't prove itself correct fails loudly.
import { readFileSync } from "node:fs";
import { ARCHIVE_APP_ID, ARCHIVE_FORMAT, isSupportedArchiveMeta } from "../src/lib/archive-format";
import { prisma } from "../src/lib/prisma";
import { recomputePRsForExercises } from "../src/server/services/prs";
import { runIntegrityChecks } from "../src/server/services/integrity";
import { runAsSystem } from "../src/server/services/user";
import type { EquipmentType, ExerciseCategory, MuscleGroup, MuscleRole, SetType } from "@prisma/client";

type Archive = {
  meta: { app: string; format: number; version: string; exportedAt: string };
  user: { name: string; weightUnit: "KG" | "LB" };
  exercises: {
    name: string;
    category: ExerciseCategory;
    equipment: EquipmentType | null;
    notes: string | null;
    isCustom: boolean;
    muscles: { muscle: MuscleGroup; role: MuscleRole }[];
    aliases: string[];
  }[];
  workouts: {
    date: string;
    name: string;
    /** Absent in archives from before 1.1.5. */
    location?: string | null;
    notes: string | null;
    durationMin: number | null;
    completedAt: string | null;
    importBatchId: string | null;
    exercises: {
      exercise: string;
      order: number;
      supersetGroup: number | null;
      notes: string | null;
      sets: {
        order: number;
        type: SetType;
        weightKg: number | null;
        reps: number;
        rpe: number | null;
        completedAt: string | null;
      }[];
    }[];
  }[];
  templates: {
    name: string;
    notes: string | null;
    archived: boolean;
    exercises: {
      exercise: string;
      order: number;
      supersetGroup: number | null;
      notes: string | null;
      sets: { order: number; type: SetType; targetReps: number | null; targetWeightKg: number | null }[];
    }[];
  }[];
  goals: unknown[];
  bodyMetrics: {
    date: string;
    weightKg: number | null;
    waistCm: number | null;
    chestCm: number | null;
    armCm: number | null;
    thighCm: number | null;
    bodyFatPct: number | null;
    notes: string | null;
  }[];
};

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("Usage: npm run db:restore -- <path-to-export.json>");
  const archive = JSON.parse(readFileSync(path, "utf8")) as Archive;
  // Archives keep the app id "workout-tracker" under the NITOR name too.
  if (!isSupportedArchiveMeta(archive.meta)) {
    throw new Error(
      `Not a supported export archive: expected meta.app "${ARCHIVE_APP_ID}" and meta.format ${ARCHIVE_FORMAT}.`,
    );
  }

  const existingWorkouts = await prisma.workout.count();
  if (existingWorkouts > 0 && !process.argv.includes("--merge")) {
    throw new Error(
      `Database already holds ${existingWorkouts} workouts. Restore targets a fresh database; pass --merge to add anyway (same-timestamp workouts are skipped).`,
    );
  }

  // 1. User (create or reuse the single owner row).
  const user =
    (await prisma.user.findFirst()) ??
    (await prisma.user.create({
      data: { name: archive.user.name, weightUnit: archive.user.weightUnit },
    }));

  // 2. Exercises by name: create missing, merge missing aliases/muscles.
  const idByName = new Map<string, string>();
  for (const exercise of archive.exercises) {
    const existing = await prisma.exercise.findUnique({
      where: { name: exercise.name },
      include: { aliases: true, muscles: true },
    });
    if (existing) {
      idByName.set(exercise.name, existing.id);
      const knownAliases = new Set(existing.aliases.map((a) => a.alias));
      for (const alias of exercise.aliases) {
        if (knownAliases.has(alias)) continue;
        const clash = await prisma.exerciseAlias.findUnique({ where: { alias } });
        if (!clash) {
          await prisma.exerciseAlias.create({
            data: { exerciseId: existing.id, alias },
          });
        }
      }
      continue;
    }
    const created = await prisma.exercise.create({
      data: {
        name: exercise.name,
        category: exercise.category,
        equipment: exercise.equipment,
        notes: exercise.notes,
        isCustom: exercise.isCustom,
        muscles: { create: exercise.muscles },
        aliases: {
          create: exercise.aliases.map((alias) => ({ alias })),
        },
      },
    });
    idByName.set(exercise.name, created.id);
  }
  const resolve = async (name: string): Promise<string> => {
    const cached = idByName.get(name);
    if (cached) return cached;
    // Never lose data: unknown names become custom exercises.
    const created = await prisma.exercise.create({
      data: { name, category: "STRENGTH", isCustom: true },
    });
    idByName.set(name, created.id);
    console.warn(`  created missing exercise "${name}"`);
    return created.id;
  };

  // 3. Workouts (skip exact-timestamp duplicates in --merge mode).
  const existingDates = new Set(
    (await prisma.workout.findMany({ select: { date: true } })).map((w) =>
      w.date.toISOString(),
    ),
  );
  let workoutsCreated = 0;
  let workoutsSkipped = 0;
  const affectedExerciseIds = new Set<string>();
  for (const workout of archive.workouts) {
    if (existingDates.has(new Date(workout.date).toISOString())) {
      workoutsSkipped += 1;
      continue;
    }
    const entryData = [];
    for (const entry of workout.exercises) {
      const exerciseId = await resolve(entry.exercise);
      affectedExerciseIds.add(exerciseId);
      entryData.push({
        exerciseId,
        order: entry.order,
        supersetGroup: entry.supersetGroup,
        notes: entry.notes,
        sets: {
          create: entry.sets.map((set) => ({
            order: set.order,
            type: set.type,
            weightKg: set.weightKg,
            reps: set.reps,
            rpe: set.rpe,
            completedAt: set.completedAt ? new Date(set.completedAt) : null,
          })),
        },
      });
    }
    await prisma.workout.create({
      data: {
        userId: user.id,
        name: workout.name,
        location: workout.location ?? null,
        date: new Date(workout.date),
        notes: workout.notes,
        durationMin: workout.durationMin,
        completedAt: workout.completedAt ? new Date(workout.completedAt) : null,
        importBatchId: workout.importBatchId,
        exercises: { create: entryData },
      },
    });
    workoutsCreated += 1;
  }

  // 4. Templates.
  let templatesCreated = 0;
  for (const template of archive.templates) {
    const entryData = [];
    for (const entry of template.exercises) {
      entryData.push({
        exerciseId: await resolve(entry.exercise),
        order: entry.order,
        supersetGroup: entry.supersetGroup,
        notes: entry.notes,
        sets: { create: entry.sets },
      });
    }
    await prisma.template.create({
      data: {
        userId: user.id,
        name: template.name,
        notes: template.notes,
        archivedAt: template.archived ? new Date() : null,
        exercises: { create: entryData },
      },
    });
    templatesCreated += 1;
  }

  // 5. Body metrics.
  for (const metric of archive.bodyMetrics) {
    await prisma.bodyMetric.create({
      data: { ...metric, date: new Date(metric.date), userId: user.id },
    });
  }

  // 6. Replay PR history from the restored workouts.
  await prisma.$transaction(
    async (tx) => {
      await recomputePRsForExercises(tx, user.id, [...affectedExerciseIds]);
    },
    { timeout: 300_000 },
  );

  console.log(
    `Restored: ${workoutsCreated} workouts (${workoutsSkipped} skipped), ${templatesCreated} templates, ${archive.bodyMetrics.length} body metrics.`,
  );

  // 7. Prove it.
  const report = await runAsSystem(() =>
    runIntegrityChecks(Intl.DateTimeFormat().resolvedOptions().timeZone),
  );
  if (report.issues.length === 0) {
    console.log("Integrity audit: ✓ all checks passed.");
  } else {
    for (const issue of report.issues) {
      console.log(`  ${issue.level === "fail" ? "✗" : "⚠"} [${issue.check}] ${issue.detail}`);
    }
  }
  process.exitCode = report.ok ? 0 : 1;
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
