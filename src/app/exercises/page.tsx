import type { Metadata } from "next";
import { LibraryBrowser } from "@/components/exercises/library-browser";
import { PageHeader } from "@/components/ui/page-header";
import { getLibraryOverview } from "@/server/services/exercises";
import { getUserTimeZone } from "@/server/timezone";

export const metadata: Metadata = { title: "Exercises" };
export const dynamic = "force-dynamic";

export default async function ExercisesPage() {
  const exercises = await getLibraryOverview(await getUserTimeZone());

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Exercises" />
      <LibraryBrowser exercises={exercises} />
    </div>
  );
}
