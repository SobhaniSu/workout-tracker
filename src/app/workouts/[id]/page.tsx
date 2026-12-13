import { ChevronLeft, MapPin, Trophy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { WorkoutActions } from "@/components/workout/workout-actions";
import { PR_TYPE_LABELS } from "@/lib/constants";
import { setVolumeKg } from "@/lib/formulas";
import {
  cn,
  formatVolumeKg,
  formatWeight,
  plural,
  setTypeLabels,
} from "@/lib/utils";
import { getWorkoutPRs } from "@/server/services/prs";
import { getTemplates } from "@/server/services/templates";
import { getWorkoutForLogging } from "@/server/services/workouts";
import type { PersonalRecordType } from "@prisma/client";

export const metadata: Metadata = { title: "Workout" };
export const dynamic = "force-dynamic";

export default async function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const workout = await getWorkoutForLogging(id);
  if (!workout) notFound();
  if (!workout.completed) redirect("/workouts/active");
  const { active: activeTemplates } = await getTemplates();
  // Baselines are stored but not celebrated — badges mark real improvements.
  const prs = (await getWorkoutPRs(id)).filter((pr) => !pr.isBaseline);
  // A single set can hold several records (e.g. heaviest weight AND best e1RM).
  const prsBySet = new Map<string, PersonalRecordType[]>();
  for (const pr of prs) {
    if (!pr.setId) continue;
    prsBySet.set(pr.setId, [...(prsBySet.get(pr.setId) ?? []), pr.type]);
  }

  const allSets = workout.entries.flatMap((entry) => entry.sets);
  const volumeKg = allSets
    .filter((set) => set.type !== "WARMUP")
    .reduce((sum, set) => sum + setVolumeKg(set.weightKg, set.reps), 0);

  const dateLabel = new Date(workout.startedAt).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <>
      <header className="mb-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/workouts"
              aria-label="Back to workouts"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-surface hover:text-fg"
            >
              <ChevronLeft className="size-5" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-semibold tracking-tight">
                {workout.name}
              </h1>
              <p className="flex min-w-0 items-center gap-1.5 text-sm text-fg-muted">
                <span className="shrink-0">{dateLabel}</span>
                {workout.location && (
                  <>
                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{workout.location}</span>
                  </>
                )}
              </p>
            </div>
          </div>
          <WorkoutActions
            workoutId={workout.id}
            location={workout.location}
            templates={activeTemplates.map((t) => ({ id: t.id, name: t.name }))}
          />
        </div>
        <p className="mt-3 text-sm text-fg-muted">
          {workout.durationMin ? `${workout.durationMin} min · ` : ""}
          {plural(workout.entries.length, "exercise")} ·{" "}
          {plural(allSets.length, "set")} · {formatVolumeKg(volumeKg)}
          {prs.length > 0 && (
            <span className="ml-2 inline-flex items-center gap-1 text-warning">
              <Trophy className="size-3.5" />
              {prs.length} PR{prs.length > 1 ? "s" : ""}
            </span>
          )}
        </p>
      </header>

      <div className="space-y-3">
        {workout.entries.map((entry) => (
          <section
            key={entry.id}
            className={cn(
              "rounded-card border border-border bg-surface px-4 py-3.5",
              entry.supersetGroup !== null && "border-l-2 border-l-accent/70",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-tight">
                {entry.exercise.name}
              </h2>
              {entry.supersetGroup !== null && (
                <Badge variant="accent">Superset</Badge>
              )}
            </div>
            {entry.notes && (
              <p className="mt-1 text-xs text-fg-subtle">{entry.notes}</p>
            )}
            <div className="mt-2.5 space-y-1">
              {entry.sets.map((set, index) => {
                const labels = setTypeLabels(entry.sets.map((s) => s.type));
                const setPRs = prsBySet.get(set.id) ?? [];
                return (
                  <div
                    key={set.id}
                    className={cn(
                      "flex flex-wrap items-center gap-x-3 gap-y-1 text-sm tabular-nums",
                      set.type === "WARMUP" && "opacity-50",
                    )}
                  >
                    <span className="w-5 text-xs font-semibold text-fg-subtle">
                      {labels[index]}
                    </span>
                    <span className="font-medium">
                      {formatWeight(set.weightKg)}
                      {set.weightKg ? " kg" : ""} × {set.reps}
                    </span>
                    {set.rpe !== null && (
                      <span className="text-xs text-fg-subtle">@{set.rpe}</span>
                    )}
                    {setPRs.map((type) => (
                      <Badge key={type} variant="accent" className="gap-1">
                        <Trophy className="size-3" />
                        {PR_TYPE_LABELS[type]}
                      </Badge>
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
