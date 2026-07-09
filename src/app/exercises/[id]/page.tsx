import {
  ChevronLeft,
  Equal,
  Plus,
  Repeat,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnalyticsPanel } from "@/components/exercises/analytics-panel";
import { ExerciseNotes } from "@/components/exercises/exercise-notes";
import { SessionHistory } from "@/components/exercises/session-history";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { RecommendationAction } from "@/lib/analytics/recommendation";
import {
  CATEGORY_LABELS,
  EQUIPMENT_LABELS,
  MUSCLE_GROUP_LABELS,
  PR_TYPE_LABELS,
} from "@/lib/constants";
import { cn, formatVolumeKg, formatWeight, plural } from "@/lib/utils";
import { getExerciseAnalytics } from "@/server/services/analytics";
import type { CurrentPRDTO } from "@/types/analytics";
import type { PersonalRecordType } from "@prisma/client";

export const metadata: Metadata = { title: "Exercise" };
export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

function lastPerformedLabel(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / DAY_MS);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

const ACTION_META: Record<
  RecommendationAction,
  { label: string; icon: typeof TrendingUp }
> = {
  increase: { label: "Add weight", icon: TrendingUp },
  "add-rep": { label: "Add a rep", icon: Plus },
  repeat: { label: "Repeat", icon: Repeat },
  reduce: { label: "Deload", icon: TrendingDown },
  maintain: { label: "Maintain", icon: Equal },
};

const PR_ORDER: PersonalRecordType[] = [
  "MAX_WEIGHT",
  "MAX_E1RM",
  "MAX_REPS",
  "MAX_SESSION_VOLUME",
];

function prValue(pr: CurrentPRDTO): string {
  switch (pr.type) {
    case "MAX_WEIGHT":
      return `${formatWeight(pr.value)} kg`;
    case "MAX_E1RM":
      return `${formatWeight(Math.round(pr.value * 10) / 10)} kg`;
    case "MAX_REPS":
      return `${pr.value}`;
    case "MAX_SESSION_VOLUME":
      return formatVolumeKg(pr.value);
  }
}

export default async function ExercisePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const analytics = await getExerciseAnalytics(id);
  if (!analytics) notFound();
  const { exercise, sessions, stats, currentPRs, insights, recommendation } =
    analytics;
  const lastSession = sessions[sessions.length - 1];
  const orderedPRs = PR_ORDER.map((type) =>
    currentPRs.find((pr) => pr.type === type),
  ).filter((pr): pr is CurrentPRDTO => Boolean(pr));

  return (
    <>
      <header className="mb-6">
        <div className="flex items-start gap-2">
          <Link
            href="/exercises"
            aria-label="Back to exercises"
            className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-surface hover:text-fg"
          >
            <ChevronLeft className="size-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">
              {exercise.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Badge variant="outline">{CATEGORY_LABELS[exercise.category]}</Badge>
              {exercise.equipment && (
                <Badge variant="outline">
                  {EQUIPMENT_LABELS[exercise.equipment]}
                </Badge>
              )}
              {exercise.muscles.map((mapping) => (
                <Badge
                  key={mapping.muscle}
                  variant={mapping.role === "PRIMARY" ? "accent" : "default"}
                >
                  {MUSCLE_GROUP_LABELS[mapping.muscle]}
                </Badge>
              ))}
            </div>
            {lastSession && (
              <p className="mt-2 text-sm text-fg-muted">
                Last performed {lastPerformedLabel(lastSession.date)} ·{" "}
                {plural(sessions.length, "session")}
              </p>
            )}
          </div>
        </div>
      </header>

      {sessions.length === 0 ? (
        <div className="space-y-6">
          <EmptyState
            icon={TrendingUp}
            title="No completed sessions yet"
            description="Log this exercise in a workout — progression charts, records, and recommendations appear after your first session."
          />
          <ExerciseNotes exerciseId={exercise.id} initialNotes={exercise.notes} />
        </div>
      ) : (
        <div className="space-y-6">
          {recommendation && (
            <Card className="border-accent/40 bg-accent-soft p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-accent uppercase">
                    {(() => {
                      const Icon = ACTION_META[recommendation.action].icon;
                      return <Icon className="size-3.5" />;
                    })()}
                    Next session · {ACTION_META[recommendation.action].label}
                  </p>
                  <p className="mt-1.5 text-xl font-semibold tracking-tight tabular-nums">
                    {recommendation.targetWeightKg !== null
                      ? `${formatWeight(recommendation.targetWeightKg)} kg × ${recommendation.targetReps}`
                      : `${recommendation.targetReps} reps`}
                  </p>
                  <p className="mt-1 text-sm text-fg-muted">
                    {recommendation.reason}
                  </p>
                </div>
              </div>
            </Card>
          )}

          {insights.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {insights.map((insight) => (
                <span
                  key={insight.type}
                  title={insight.detail}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium",
                    insight.tone === "positive" && "bg-success-soft text-success",
                    insight.tone === "warning" && "bg-warning/10 text-warning",
                    insight.tone === "neutral" && "bg-surface-2 text-fg-muted",
                  )}
                >
                  {insight.message}
                </span>
              ))}
            </div>
          )}

          {orderedPRs.length > 0 && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {orderedPRs.map((pr) => (
                <Card key={pr.type} className="p-4">
                  <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-fg-muted uppercase">
                    <Trophy className="size-3.5 text-warning" />
                    {PR_TYPE_LABELS[pr.type]}
                  </p>
                  <p className="mt-2 text-lg font-semibold tracking-tight tabular-nums">
                    {prValue(pr)}
                    {pr.type === "MAX_WEIGHT" && pr.reps !== null && (
                      <span className="ml-1 text-sm font-normal text-fg-muted">
                        × {pr.reps}
                      </span>
                    )}
                    {pr.type === "MAX_REPS" && (
                      <span className="ml-1 text-sm font-normal text-fg-muted">
                        reps
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-fg-subtle">
                    {new Date(pr.date).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </Card>
              ))}
            </div>
          )}

          <AnalyticsPanel sessions={sessions} />

          {stats && (
            <Card className="p-5">
              <h2 className="mb-4 text-sm font-semibold tracking-tight">
                Lifetime
              </h2>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                {[
                  { label: "Volume", value: formatVolumeKg(stats.totalVolumeKg) },
                  { label: "Workouts", value: String(stats.sessions) },
                  { label: "Sets", value: stats.totalSets.toLocaleString("en-GB") },
                  { label: "Reps", value: stats.totalReps.toLocaleString("en-GB") },
                  { label: "Avg reps / set", value: String(stats.avgRepsPerSet) },
                  {
                    label: "Avg weight",
                    value:
                      stats.avgWeightKg === null
                        ? "—"
                        : `${stats.avgWeightKg} kg`,
                  },
                  {
                    label: "Avg session volume",
                    value: formatVolumeKg(stats.avgSessionVolumeKg),
                  },
                  {
                    label: "Longest streak",
                    value: plural(stats.longestWeeklyStreak, "week"),
                  },
                  {
                    label: "Avg days between",
                    value:
                      stats.avgDaysBetweenSessions === null
                        ? "—"
                        : String(stats.avgDaysBetweenSessions),
                  },
                ].map((item) => (
                  <div key={item.label}>
                    <dt className="text-xs text-fg-subtle">{item.label}</dt>
                    <dd className="mt-0.5 text-sm font-semibold tracking-tight tabular-nums">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}

          <div>
            <h2 className="mb-3 text-xs font-medium tracking-wide text-fg-subtle uppercase">
              History
            </h2>
            <SessionHistory sessions={sessions} />
          </div>

          <ExerciseNotes exerciseId={exercise.id} initialNotes={exercise.notes} />
        </div>
      )}
    </>
  );
}
