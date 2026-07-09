import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActiveWorkout } from "@/components/workout/active-workout";
import {
  getExerciseLibrary,
  getRecentExerciseIds,
} from "@/server/services/exercises";
import { getActiveWorkout } from "@/server/services/workouts";

export const metadata: Metadata = { title: "Active workout" };
export const dynamic = "force-dynamic";

export default async function ActiveWorkoutPage() {
  const workout = await getActiveWorkout();
  if (!workout) redirect("/workouts");
  const [library, recentIds] = await Promise.all([
    getExerciseLibrary(),
    getRecentExerciseIds(),
  ]);
  return (
    <ActiveWorkout
      initial={workout}
      library={library}
      recentIds={recentIds}
      mode="active"
    />
  );
}
