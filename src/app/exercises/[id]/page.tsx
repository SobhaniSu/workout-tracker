import {
  ChartColumnDecreasing,
  ChartColumnIncreasing,
  Clock,
  Equal,
  Plus,
  Repeat,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecordRise } from "@/components/brand/mark";
import { AnalyticsPanel } from "@/components/exercises/analytics-panel";
import { ExerciseNotes } from "@/components/exercises/exercise-notes";
import { type HistoryRow, SessionHistory } from "@/components/exercises/session-history";
import { BackLink } from "@/components/ui/back-link";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup, ListRow, ListSection } from "@/components/ui/list";
import { PageHeader } from "@/components/ui/page-header";
import type { ExerciseInsight } from "@/lib/analytics/progress";
import type { RecommendationAction } from "@/lib/analytics/recommendation";
import { compareTopSets, describeComparison, formatSet, formatSetsCompact, topSet } from "@/lib/compare";
import { CATEGORY_LABELS, EQUIPMENT_LABELS, MUSCLE_GROUP_LABELS } from "@/lib/constants";
import { formatCompactDate, formatDayLabel } from "@/lib/dates";
import { RECORD_LABELS, RECORD_ORDER, formatRecordValue } from "@/lib/record-format";
import { formatVolumeKg, plural } from "@/lib/utils";
import { getExerciseAnalytics } from "@/server/services/analytics";
import { getUserTimeZone } from "@/server/timezone";
import type { CurrentPRDTO } from "@/types/analytics";

export const metadata: Metadata = { title: "Exercise" };
export const dynamic = "force-dynamic";

const ACTION_META: Record<RecommendationAction, { label: string; icon: LucideIcon }> = {
  increase: { label: "Add weight", icon: TrendingUp },
  "add-rep": { label: "Add a rep", icon: Plus },
  repeat: { label: "Repeat", icon: Repeat },
  reduce: { label: "Deload", icon: TrendingDown },
  maintain: { label: "Maintain", icon: Equal },
};

const INSIGHT_ICONS: Record<ExerciseInsight["type"], LucideIcon> = {
  improving: TrendingUp,
  declining: TrendingDown,
  plateau: Equal,
  inactive: Clock,
  "volume-spike": ChartColumnIncreasing,
  "volume-drop": ChartColumnDecreasing,
};

// One exercise (v1.3 quiet lists): the engine's target for next time as the
// hero, then trends, records, charts, every session, lifetime totals, notes.
export default async function ExercisePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const timeZone = await getUserTimeZone();
  const analytics = await getExerciseAnalytics(id, timeZone);
  if (!analytics) notFound();
  const { exercise, sessions, stats, currentPRs, insights, recommendation } = analytics;
  const now = new Date();

  const primary = exercise.muscles
    .filter((m) => m.role === "PRIMARY")
    .map((m) => MUSCLE_GROUP_LABELS[m.muscle])
    .join(", ");
  const eyebrow = [
    exercise.category !== "STRENGTH" ? CATEGORY_LABELS[exercise.category] : null,
    exercise.equipment ? EQUIPMENT_LABELS[exercise.equipment] : null,
    primary || null,
  ]
    .filter(Boolean)
    .join(" · ");
  const description =
    sessions.length > 0
      ? `${plural(sessions.length, "session")} since ${formatCompactDate(new Date(sessions[0].date), now, timeZone)}`
      : undefined;

  const orderedPRs = RECORD_ORDER.map((type) => currentPRs.find((pr) => pr.type === type)).filter(
    (pr): pr is CurrentPRDTO => Boolean(pr),
  );

  const history: HistoryRow[] = sessions
    .map((session, index) => {
      const top = topSet(session.sets);
      return {
        workoutId: session.workoutId,
        summary: formatSetsCompact(session.sets) || (top ? formatSet(top) : ""),
        detail: `${formatDayLabel(session.date, now, timeZone)} · ${session.workoutName}`,
        change: describeComparison(
          compareTopSets(session.sets, index > 0 ? sessions[index - 1].sets : null),
        ),
      };
    })
    .reverse();

  const ActionIcon = recommendation ? ACTION_META[recommendation.action].icon : null;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="-mt-2 mb-3">
        <BackLink href="/exercises" label="Exercises" />
      </div>
      <PageHeader eyebrow={eyebrow || undefined} title={exercise.name} description={description} />

      {sessions.length === 0 ? (
        <>
          <div className="mb-7">
            <EmptyState
              icon={TrendingUp}
              title="No completed sessions yet"
              description="Log this exercise in a workout — progression charts, records, and recommendations appear after your first session."
            />
          </div>
          <ExerciseNotes exerciseId={exercise.id} initialNotes={exercise.notes} />
        </>
      ) : (
        <>
          {recommendation && ActionIcon && (
            <div className="mb-7 flex items-center gap-4 rounded-card bg-surface px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-[0.8125rem] text-fg-muted">
                  Next time · {ACTION_META[recommendation.action].label}
                </p>
                <p className="text-xl leading-tight font-semibold tracking-tight text-accent tabular-nums">
                  {recommendation.targetWeightKg !== null
                    ? formatSet({ weightKg: recommendation.targetWeightKg, reps: recommendation.targetReps })
                    : plural(recommendation.targetReps, "rep")}
                </p>
                <p className="mt-0.5 text-[0.8125rem] text-fg-muted">{recommendation.reason}</p>
              </div>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-fg-muted">
                <ActionIcon className="size-5" aria-hidden />
              </span>
            </div>
          )}

          {insights.length > 0 && (
            <ListSection title="Trends">
              <ListGroup>
                {insights.map((insight) => (
                  <ListRow
                    key={insight.type}
                    icon={INSIGHT_ICONS[insight.type]}
                    // Direction is in the words; only a warning earns colour.
                    tone={insight.tone === "warning" ? "warning" : "neutral"}
                    title={insight.message}
                    subtitle={insight.detail}
                  />
                ))}
              </ListGroup>
            </ListSection>
          )}

          {orderedPRs.length > 0 && (
            // Standing bests (baselines included) are reference, not a
            // moment: neutral tiles, porphyry stays with new bests.
            <ListSection title="Records">
              <ListGroup>
                {orderedPRs.map((pr) => (
                  <ListRow
                    key={pr.type}
                    icon={RecordRise}
                    title={RECORD_LABELS[pr.type]}
                    subtitle={formatDayLabel(pr.date, now, timeZone)}
                    trailing={
                      <span className="text-[0.9375rem] font-medium tabular-nums">{formatRecordValue(pr)}</span>
                    }
                  />
                ))}
              </ListGroup>
            </ListSection>
          )}

          <AnalyticsPanel sessions={sessions} timeZone={timeZone} nowMs={now.getTime()} />

          <ListSection title="History" action={plural(sessions.length, "session")}>
            <SessionHistory rows={history} />
          </ListSection>

          {stats && (
            <ListSection title="Lifetime">
              <ListGroup>
                <dl className="grid grid-cols-3 gap-x-3 gap-y-4 px-4 py-4">
                  {[
                    { label: "Volume", value: formatVolumeKg(stats.totalVolumeKg) },
                    { label: "Sets", value: stats.totalSets.toLocaleString("en-GB") },
                    { label: "Reps", value: stats.totalReps.toLocaleString("en-GB") },
                    {
                      label: "Avg weight",
                      value: stats.avgWeightKg === null ? "—" : `${stats.avgWeightKg} kg`,
                    },
                    { label: "Avg reps / set", value: String(stats.avgRepsPerSet) },
                    { label: "Avg session", value: formatVolumeKg(stats.avgSessionVolumeKg) },
                    { label: "Longest streak", value: plural(stats.longestWeeklyStreak, "week") },
                    {
                      label: "Days between",
                      value:
                        stats.avgDaysBetweenSessions === null
                          ? "—"
                          : String(stats.avgDaysBetweenSessions),
                    },
                    { label: "Workouts", value: String(stats.sessions) },
                  ].map((item) => (
                    // Value above its label, but dt stays first in the DOM.
                    <div key={item.label} className="flex min-w-0 flex-col-reverse">
                      <dt className="mt-0.5 text-xs text-fg-muted">{item.label}</dt>
                      <dd className="truncate text-[0.9375rem] font-semibold tabular-nums">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </ListGroup>
            </ListSection>
          )}

          <ExerciseNotes exerciseId={exercise.id} initialNotes={exercise.notes} />
        </>
      )}
    </div>
  );
}
