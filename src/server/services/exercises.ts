import { Prisma } from "@prisma/client";
import { compareTopSets, describeComparison, formatSet, topSet } from "@/lib/compare";
import { CATEGORY_LABELS, EQUIPMENT_LABELS, MUSCLE_GROUP_LABELS } from "@/lib/constants";
import { formatCompactDate, formatDayLabel } from "@/lib/dates";
import { builtInSynonyms } from "@/lib/exercise-synonyms";
import { groupLibrary, type LibraryGroup } from "@/lib/library";
import { prisma } from "@/lib/prisma";
import { plural } from "@/lib/utils";
import type { LibraryEntryDTO, LibraryExerciseDTO } from "@/types/workout";
import { getOwnerUser } from "./user";

/**
 * The Exercises tab: every exercise with how much and how lately you've
 * trained it, grouped "yours first" (lib/library.ts). Recent ones also get
 * their latest top set and the change vs the session before.
 *
 * Two queries instead of loading every entry: one SQL pass ranks each
 * exercise's sessions (count + the latest two), then only those sets load.
 */
export async function getLibraryOverview(timeZone: string): Promise<LibraryEntryDTO[]> {
  const user = await getOwnerUser();
  const now = new Date();

  const [exercises, ranked] = await Promise.all([
    prisma.exercise.findMany({
      where: { deletedAt: null },
      include: { muscles: { where: { role: "PRIMARY" } }, aliases: true },
    }),
    prisma.$queryRaw<{ id: string; exerciseId: string; date: Date; rn: number; sessions: number }[]>(Prisma.sql`
      SELECT "id", "exerciseId", "date", "rn", "sessions" FROM (
        SELECT we."id", we."exerciseId", w."date",
          ROW_NUMBER() OVER (PARTITION BY we."exerciseId" ORDER BY w."date" DESC, we."id")::int AS "rn",
          COUNT(*) OVER (PARTITION BY we."exerciseId")::int AS "sessions"
        FROM "WorkoutExercise" we
        JOIN "Workout" w ON w."id" = we."workoutId"
        WHERE w."userId" = ${user.id} AND w."completedAt" IS NOT NULL AND w."deletedAt" IS NULL
      ) AS ranked
      WHERE "rn" <= 2`),
  ]);

  const latest = new Map<string, { sessions: number; entries: { id: string; date: Date }[] }>();
  for (const row of [...ranked].sort((a, b) => a.rn - b.rn)) {
    const usage = latest.get(row.exerciseId) ?? { sessions: row.sessions, entries: [] };
    usage.entries.push({ id: row.id, date: row.date });
    latest.set(row.exerciseId, usage);
  }

  const groups = groupLibrary(
    exercises.map((exercise) => {
      const usage = latest.get(exercise.id);
      return { exercise, name: exercise.name, lastDate: usage?.entries[0].date ?? null, usage };
    }),
    now,
  );

  const recentEntryIds = groups.recent.flatMap((item) => item.usage?.entries.map((e) => e.id) ?? []);
  const sets = await prisma.workoutSet.findMany({
    where: { workoutExerciseId: { in: recentEntryIds } },
    orderBy: { order: "asc" },
    select: { workoutExerciseId: true, type: true, weightKg: true, reps: true },
  });
  const setsByEntry = new Map<string, typeof sets>();
  for (const set of sets) {
    setsByEntry.set(set.workoutExerciseId, [...(setsByEntry.get(set.workoutExerciseId) ?? []), set]);
  }

  const order: LibraryGroup[] = ["recent", "earlier", "new"];
  return order.flatMap((group) =>
    groups[group].map(({ exercise, usage }): LibraryEntryDTO => {
      const base = {
        id: exercise.id,
        name: exercise.name,
        aliases: [...exercise.aliases.map((a) => a.alias), ...builtInSynonyms(exercise.name)],
        group,
        change: null,
      };
      if (group === "new" || !usage) {
        const muscles = exercise.muscles.map((m) => MUSCLE_GROUP_LABELS[m.muscle]).join(", ");
        const equipment = exercise.equipment ? EQUIPMENT_LABELS[exercise.equipment] : null;
        return {
          ...base,
          detail: [muscles, equipment].filter(Boolean).join(" · ") || CATEGORY_LABELS[exercise.category],
        };
      }
      const [last, previous] = usage.entries;
      if (group === "earlier") {
        return {
          ...base,
          detail: `${plural(usage.sessions, "session")} · last ${formatCompactDate(last.date, now, timeZone)}`,
        };
      }
      const lastSets = setsByEntry.get(last.id) ?? [];
      const top = topSet(lastSets);
      const day = formatDayLabel(last.date.toISOString(), now, timeZone);
      return {
        ...base,
        detail: top ? `${day} · ${formatSet(top)}` : day,
        change: describeComparison(
          compareTopSets(lastSets, previous ? (setsByEntry.get(previous.id) ?? []) : null),
        ),
      };
    }),
  );
}

// The library is small (tens of exercises), so the picker gets the whole
// thing and searches client-side — instant, no roundtrips per keystroke.
export async function getExerciseLibrary(): Promise<LibraryExerciseDTO[]> {
  const exercises = await prisma.exercise.findMany({
    where: { deletedAt: null },
    orderBy: { name: "asc" },
    include: {
      muscles: { where: { role: "PRIMARY" } },
      aliases: true,
    },
  });
  return exercises.map((exercise) => ({
    id: exercise.id,
    name: exercise.name,
    equipment: exercise.equipment,
    primaryMuscles: exercise.muscles.map((mapping) => mapping.muscle),
    // Built-in German names are searchable too ("Kniebeuge" → Back Squat).
    aliases: [
      ...exercise.aliases.map((alias) => alias.alias),
      ...builtInSynonyms(exercise.name),
    ],
  }));
}

/** Exercise ids the user trained most recently, for the picker's Recent section. */
export async function getRecentExerciseIds(limit = 8): Promise<string[]> {
  const user = await getOwnerUser();
  const entries = await prisma.workoutExercise.findMany({
    where: { workout: { userId: user.id, deletedAt: null } },
    orderBy: { workout: { date: "desc" } },
    take: 60,
    select: { exerciseId: true },
  });
  const seen = new Set<string>();
  for (const entry of entries) {
    seen.add(entry.exerciseId);
    if (seen.size >= limit) break;
  }
  return [...seen];
}

export async function updateExerciseNotes(
  exerciseId: string,
  notes: string | null,
): Promise<void> {
  const exercise = await prisma.exercise.findFirst({
    where: { id: exerciseId, deletedAt: null },
  });
  if (!exercise) throw new Error("Exercise not found.");
  await prisma.exercise.update({
    where: { id: exerciseId },
    data: { notes },
  });
}

export async function createCustomExercise(
  name: string,
): Promise<LibraryExerciseDTO> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Enter an exercise name.");

  const clash = await prisma.exercise.findFirst({
    where: { name: trimmed },
    include: { aliases: false },
  });
  if (clash) {
    throw new Error(
      clash.deletedAt
        ? "An archived exercise has this name. Restore it from the library instead."
        : "An exercise with this name already exists.",
    );
  }
  const aliasClash = await prisma.exerciseAlias.findFirst({
    where: { alias: trimmed },
    include: { exercise: { select: { name: true } } },
  });
  if (aliasClash) {
    throw new Error(`"${trimmed}" is already an alias of ${aliasClash.exercise.name}.`);
  }

  const exercise = await prisma.exercise.create({
    data: { name: trimmed, category: "STRENGTH", isCustom: true },
  });
  return {
    id: exercise.id,
    name: exercise.name,
    equipment: exercise.equipment,
    primaryMuscles: [],
    aliases: [],
  };
}
