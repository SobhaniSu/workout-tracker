import type { Metadata } from "next";
import {
  LibraryBrowser,
  type LibraryEntry,
} from "@/components/exercises/library-browser";
import { PageHeader } from "@/components/ui/page-header";
import { builtInSynonyms } from "@/lib/exercise-synonyms";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Exercises" };
export const dynamic = "force-dynamic";

export default async function ExercisesPage() {
  const exercises = await prisma.exercise.findMany({
    where: { deletedAt: null },
    include: {
      muscles: { orderBy: { role: "asc" } },
      aliases: true,
    },
    orderBy: { name: "asc" },
  });

  const entries: LibraryEntry[] = exercises.map((exercise) => ({
    id: exercise.id,
    name: exercise.name,
    category: exercise.category,
    equipment: exercise.equipment,
    aliases: [
      ...exercise.aliases.map((alias) => alias.alias),
      ...builtInSynonyms(exercise.name),
    ],
    muscles: exercise.muscles.map((mapping) => ({
      muscle: mapping.muscle,
      role: mapping.role,
    })),
  }));

  return (
    <>
      <PageHeader
        title="Exercises"
        description={`${entries.length} exercises in your library`}
      />
      <LibraryBrowser exercises={entries} />
    </>
  );
}
