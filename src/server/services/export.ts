// Export & backup. JSON is the complete, re-importable archive (names, not
// ids, for portability and human readability); CSV is the flat sets file for
// spreadsheets. Every export runs the integrity audit and embeds the result —
// a backup you can't trust isn't a backup.
import { ARCHIVE_APP_ID, ARCHIVE_FORMAT } from "@/lib/archive-format";
import { prisma } from "@/lib/prisma";
import { workoutDayKey, zonedDayKey } from "@/lib/timezone";
import { APP_VERSION } from "@/lib/version";
import { runIntegrityChecks } from "./integrity";
import { getOwnerUser } from "./user";

// Days a person reads (the CSV date column, the filename) are calendar days
// in their zone; instants in the JSON archive stay full ISO timestamps.
function stamp(timeZone: string): string {
  return zonedDayKey(new Date(), timeZone).replace(/-/g, "");
}

export async function buildExportJson(timeZone: string): Promise<{
  filename: string;
  json: string;
}> {
  const user = await getOwnerUser();
  const integrity = await runIntegrityChecks(timeZone);

  const [exercises, workouts, templates, goals, bodyMetrics] =
    await Promise.all([
      prisma.exercise.findMany({
        where: { deletedAt: null },
        orderBy: { name: "asc" },
        include: { muscles: true, aliases: true },
      }),
      prisma.workout.findMany({
        where: { userId: user.id, deletedAt: null },
        orderBy: { date: "asc" },
        include: {
          exercises: {
            orderBy: { order: "asc" },
            include: {
              exercise: { select: { name: true } },
              sets: { orderBy: { order: "asc" } },
            },
          },
        },
      }),
      prisma.template.findMany({
        where: { userId: user.id, deletedAt: null },
        orderBy: { name: "asc" },
        include: {
          exercises: {
            orderBy: { order: "asc" },
            include: {
              exercise: { select: { name: true } },
              sets: { orderBy: { order: "asc" } },
            },
          },
        },
      }),
      prisma.goal.findMany({ where: { userId: user.id } }),
      prisma.bodyMetric.findMany({
        where: { userId: user.id },
        orderBy: { date: "asc" },
      }),
    ]);

  const payload = {
    meta: {
      app: ARCHIVE_APP_ID,
      version: APP_VERSION,
      format: ARCHIVE_FORMAT,
      exportedAt: new Date().toISOString(),
      units: { weight: "kg", length: "cm" },
      counts: integrity.counts,
      integrity: {
        ok: integrity.ok,
        checkedAt: integrity.checkedAt,
        issues: integrity.issues,
      },
      notes:
        "Personal records are derived data and deliberately not exported — they are replayed from workout history on import.",
    },
    user: { name: user.name, weightUnit: user.weightUnit },
    exercises: exercises.map((exercise) => ({
      name: exercise.name,
      category: exercise.category,
      equipment: exercise.equipment,
      notes: exercise.notes,
      isCustom: exercise.isCustom,
      muscles: exercise.muscles.map((m) => ({ muscle: m.muscle, role: m.role })),
      aliases: exercise.aliases.map((a) => a.alias),
    })),
    workouts: workouts.map((workout) => ({
      date: workout.date.toISOString(),
      name: workout.name,
      location: workout.location,
      notes: workout.notes,
      durationMin: workout.durationMin,
      completedAt: workout.completedAt?.toISOString() ?? null,
      importBatchId: workout.importBatchId,
      exercises: workout.exercises.map((entry) => ({
        exercise: entry.exercise.name,
        order: entry.order,
        supersetGroup: entry.supersetGroup,
        notes: entry.notes,
        sets: entry.sets.map((set) => ({
          order: set.order,
          type: set.type,
          weightKg: set.weightKg,
          reps: set.reps,
          rpe: set.rpe,
          completedAt: set.completedAt?.toISOString() ?? null,
        })),
      })),
    })),
    templates: templates.map((template) => ({
      name: template.name,
      notes: template.notes,
      archived: template.archivedAt !== null,
      exercises: template.exercises.map((entry) => ({
        exercise: entry.exercise.name,
        order: entry.order,
        supersetGroup: entry.supersetGroup,
        notes: entry.notes,
        sets: entry.sets.map((set) => ({
          order: set.order,
          type: set.type,
          targetReps: set.targetReps,
          targetWeightKg: set.targetWeightKg,
        })),
      })),
    })),
    goals,
    bodyMetrics,
  };

  return {
    // The filename carries the app's name; meta.app above keeps the archive id.
    filename: `nitor-export-${stamp(timeZone)}.json`,
    json: JSON.stringify(payload, null, 2),
  };
}

function csvField(value: string | number | null): string {
  if (value === null) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** One row per completed set — the spreadsheet-friendly view of history. */
export async function buildSetsCsv(timeZone: string): Promise<{
  filename: string;
  csv: string;
}> {
  const user = await getOwnerUser();
  const workouts = await prisma.workout.findMany({
    where: { userId: user.id, completedAt: { not: null }, deletedAt: null },
    orderBy: { date: "asc" },
    include: {
      exercises: {
        orderBy: { order: "asc" },
        include: {
          exercise: { select: { name: true } },
          sets: {
            where: { completedAt: { not: null } },
            orderBy: { order: "asc" },
          },
        },
      },
    },
  });

  const rows = [
    "date,workout,location,exercise,set,type,weight_kg,reps,rpe",
  ];
  for (const workout of workouts) {
    const date = workoutDayKey(workout, timeZone);
    for (const entry of workout.exercises) {
      entry.sets.forEach((set, index) => {
        rows.push(
          [
            date,
            csvField(workout.name),
            csvField(workout.location ?? ""),
            csvField(entry.exercise.name),
            index + 1,
            set.type,
            set.weightKg ?? "",
            set.reps,
            set.rpe ?? "",
          ].join(","),
        );
      });
    }
  }

  return {
    filename: `nitor-sets-${stamp(timeZone)}.csv`,
    csv: rows.join("\n") + "\n",
  };
}
