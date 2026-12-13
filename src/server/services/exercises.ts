import { builtInSynonyms } from "@/lib/exercise-synonyms";
import { prisma } from "@/lib/prisma";
import type { LibraryExerciseDTO } from "@/types/workout";
import { getOwnerUser } from "./user";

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
