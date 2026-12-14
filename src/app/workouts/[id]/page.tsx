import { ChevronLeft, Trophy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ListGroup, ListRow } from "@/components/ui/list";
import { PageHeader } from "@/components/ui/page-header";
import { WorkoutActions } from "@/components/workout/workout-actions";
import { compareTopSets, describeComparison, formatSetsCompact } from "@/lib/compare";
import { PR_TYPE_LABELS } from "@/lib/constants";
import { formatDayLabel, formatFullDate } from "@/lib/dates";
import { setVolumeKg } from "@/lib/formulas";
import { cn, formatWeight, setTypeLabels } from "@/lib/utils";
import { getTemplates } from "@/server/services/templates";
import { getWorkoutDetail } from "@/server/services/workouts";
import { getUserTimeZone } from "@/server/timezone";

export const metadata: Metadata = { title: "Workout" };
export const dynamic = "force-dynamic";

const TONE_CLASS = {
  up: "text-success",
  down: "text-fg-muted",
  neutral: "text-fg-subtle",
} as const;

// A finished workout (v1.2 quiet lists): a stat strip, then one group per
// exercise — header with the change vs the previous session, the sets with
// their records, and a "Last time" line for context.
export default async function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [workout, timeZone] = await Promise.all([getWorkoutDetail(id), getUserTimeZone()]);
  if (!workout) notFound();
  if (!workout.completed) redirect("/workouts/active");
  const { active: activeTemplates } = await getTemplates();
  const now = new Date();

  const allSets = workout.entries.flatMap((entry) => entry.sets);
  const volumeKg = allSets
    .filter((set) => set.type !== "WARMUP")
    .reduce((sum, set) => sum + setVolumeKg(set.weightKg, set.reps), 0);
  const recordCount = allSets.reduce((sum, set) => sum + set.records.length, 0);

  const stats = [
    workout.durationMin ? { value: String(workout.durationMin), unit: "min", label: "Duration" } : null,
    { value: String(allSets.length), unit: "", label: "Sets" },
    { value: Math.round(volumeKg).toLocaleString("en-GB"), unit: "kg", label: "Volume" },
    recordCount > 0
      ? { value: String(recordCount), unit: "", label: recordCount === 1 ? "Record" : "Records" }
      : null,
  ].filter((stat) => stat !== null);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="-mt-2 mb-3 flex items-center justify-between">
        <Link
          href="/workouts"
          className="-ml-2 flex items-center rounded-lg py-1 pr-2 text-[0.9375rem] text-accent hover:text-accent-hover"
        >
          <ChevronLeft className="size-5" aria-hidden />
          Workouts
        </Link>
        <WorkoutActions
          workoutId={workout.id}
          location={workout.location}
          templates={activeTemplates.map((t) => ({ id: t.id, name: t.name }))}
        />
      </div>

      <PageHeader
        eyebrow={[formatFullDate(new Date(workout.date), now, timeZone), workout.location]
          .filter(Boolean)
          .join(" · ")}
        title={workout.name}
      />

      <ListGroup className="mb-7 grid auto-cols-fr grid-flow-col py-3">
        {stats.map((stat, index) => (
          <div
            key={stat.label}
            className={cn("px-2 text-center", index > 0 && "border-l border-border")}
          >
            <div className="text-[1.0625rem] font-semibold tabular-nums">
              {stat.value}
              {stat.unit && <span className="ml-0.5 text-xs font-normal text-fg-muted">{stat.unit}</span>}
            </div>
            <div className="mt-0.5 text-xs text-fg-muted">{stat.label}</div>
          </div>
        ))}
      </ListGroup>

      {workout.notes && (
        <p className="-mt-3 mb-7 px-1 text-sm leading-relaxed text-fg-muted">{workout.notes}</p>
      )}

      <div className="space-y-4">
        {workout.entries.map((entry) => {
          const change = describeComparison(
            compareTopSets(entry.sets, entry.previous?.sets ?? null),
          );
          const labels = setTypeLabels(entry.sets.map((set) => set.type));
          const subtitle = [entry.supersetGroup !== null ? "Superset" : null, entry.notes]
            .filter(Boolean)
            .join(" · ");
          return (
            <ListGroup key={entry.id}>
              <ListRow
                href={`/exercises/${entry.exercise.id}`}
                title={<span className="font-semibold">{entry.exercise.name}</span>}
                subtitle={subtitle || undefined}
                trailing={
                  <span
                    className={cn("shrink-0 text-[0.8125rem] font-medium", TONE_CLASS[change.tone])}
                  >
                    {change.label}
                  </span>
                }
              />
              <div className="border-t border-border py-1.5">
                {entry.sets.map((set, index) => (
                  <div
                    key={set.id}
                    className="flex items-center gap-3 px-4 py-1.5 text-[0.9375rem] tabular-nums"
                  >
                    <span className="w-5 shrink-0 text-xs font-semibold text-fg-subtle">
                      {labels[index]}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 font-medium",
                        set.type === "WARMUP" && "font-normal text-fg-muted",
                      )}
                    >
                      {formatWeight(set.weightKg)}
                      {set.weightKg ? " kg" : ""} × {set.reps}
                    </span>
                    {set.rpe !== null && (
                      <span className="text-xs text-fg-subtle">@{set.rpe}</span>
                    )}
                    {set.records.length > 0 && (
                      <span className="ml-auto flex flex-wrap justify-end gap-x-2 gap-y-0.5 text-xs text-warning">
                        {set.records.map((type) => (
                          <span key={type} className="flex items-center gap-1">
                            <Trophy className="size-3.5" aria-hidden />
                            {PR_TYPE_LABELS[type]}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                ))}
              </div>
              {entry.previous && (
                <div className="flex items-baseline justify-between gap-3 border-t border-border px-4 py-2.5 text-[0.8125rem] text-fg-muted">
                  <span className="shrink-0">
                    Last time · {formatDayLabel(entry.previous.date, now, timeZone)}
                  </span>
                  <span className="text-right tabular-nums">
                    {/* Wrap between weight groups, never inside one. */}
                    {formatSetsCompact(entry.previous.sets)
                      .split(" · ")
                      .map((group, index) => (
                        <span key={index}>
                          {index > 0 && " · "}
                          <span className="whitespace-nowrap">{group}</span>
                        </span>
                      ))}
                  </span>
                </div>
              )}
            </ListGroup>
          );
        })}
      </div>
    </div>
  );
}
