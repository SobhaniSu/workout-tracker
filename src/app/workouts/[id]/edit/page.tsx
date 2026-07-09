import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ActiveWorkout } from "@/components/workout/active-workout";
import {
  getExerciseLibrary,
  getRecentExerciseIds,
} from "@/server/services/exercises";
import { getWorkoutForLogging } from "@/server/services/workouts";

export const metadata: Metadata = { title: "Edit workout" };
export const dynamic = "force-dynamic";

export default async function EditWorkoutPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const workout = await getWorkoutForLogging(id);
  if (!workout) notFound();
  if (!workout.completed) redirect("/workouts/active");
  const [library, recentIds] = await Promise.all([
    getExerciseLibrary(),
    getRecentExerciseIds(),
  ]);
  return (
    <ActiveWorkout
      initial={workout}
      library={library}
      recentIds={recentIds}
      mode="edit"
    />
  );
}
