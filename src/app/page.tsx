import { Dumbbell } from "lucide-react";
import Link from "next/link";
import { Mark, RecordRise } from "@/components/brand/mark";
import { InsightList } from "@/components/dashboard/insight-list";
import { NextUpCard } from "@/components/dashboard/next-up-card";
import { WeekStrip } from "@/components/dashboard/week-strip";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup, ListRow, ListSection } from "@/components/ui/list";
import { PageHeader } from "@/components/ui/page-header";
import { formatDayLabel } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { weeklyStreak } from "@/lib/streak";
import { zonedParts } from "@/lib/timezone";
import { plural } from "@/lib/utils";
import { trainedDaysThisWeek, usualPerWeek, weekdayIndex } from "@/lib/week";
import { getDashboardInsights } from "@/server/services/analytics";
import { getOwnerUser } from "@/server/services/user";
import {
  getNextUp,
  getStartSources,
  getWorkoutHistory,
} from "@/server/services/workouts";
import { getUserTimeZone } from "@/server/timezone";

// Reads live data on every request — must not be prerendered at build time.
export const dynamic = "force-dynamic";

function greeting(hour: number): string {
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

// Today (v1.2 "quiet lists"): one hero action (the split that's due), this
// week at a glance, two insights, recent workouts. Totals like "677
// workouts" moved off this screen — they don't change what you do today.
export default async function TodayPage() {
  const now = new Date();
  // The server runs in UTC; greeting, "today" and week boundaries follow the
  // zone the user's browser reports (lib/timezone.ts).
  const [user, timeZone] = await Promise.all([getOwnerUser(), getUserTimeZone()]);

  const [sources, nextUp, recent, insights, workoutDates] = await Promise.all([
    getStartSources(timeZone),
    getNextUp(now),
    getWorkoutHistory(3),
    getDashboardInsights(timeZone, 2),
    prisma.workout.findMany({
      where: { userId: user.id, completedAt: { not: null }, deletedAt: null },
      select: { date: true },
    }),
  ]);

  const dates = workoutDates.map((workout) => workout.date);
  const trained = trainedDaysThisWeek(dates, now, timeZone);
  const thisWeek = trained.filter(Boolean).length;
  const usual = usualPerWeek(dates, now, timeZone);
  const streak = weeklyStreak(dates, now, timeZone);

  const today = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  }).format(now);

  const lastLabel = nextUp
    ? [
        `Last ${formatDayLabel(nextUp.date, now, timeZone)}`,
        nextUp.durationMin
          ? `${nextUp.durationMin} min`
          : plural(nextUp.exerciseCount, "exercise"),
      ].join(" · ")
    : null;

  return (
    <div className="mx-auto max-w-2xl">
      {/* The mark, once, on Today only. Phone only: from md up the sidebar
          carries it. -ml-1 lines the foot serif up with the text, since the
          drawing sits inset in its 100-unit box. */}
      <Mark size={26} className="mb-3 -ml-1 block text-accent md:hidden" />
      <PageHeader
        eyebrow={today}
        title={`${greeting(zonedParts(now, timeZone).hour)}, ${user.name}`}
      >
        <Link
          href="/settings"
          aria-label="Settings, templates and import"
          className="mb-1 flex size-9 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold text-fg-muted transition-colors hover:text-fg"
        >
          {user.name?.trim()[0]?.toUpperCase() ?? "·"}
        </Link>
      </PageHeader>

      <NextUpCard nextUp={nextUp} lastLabel={lastLabel} sources={sources} />

      {recent.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="Your first session starts here"
          description="Start a workout above, or import your history from Notes in Settings. Your week, insights and recent workouts will show up here."
        />
      ) : (
        <>
          <ListSection
            title={
              usual > 0
                ? `This week · ${thisWeek} of ${usual}`
                : `This week · ${plural(thisWeek, "workout")}`
            }
            action={streak > 0 && `${plural(streak, "week")} in a row`}
          >
            <WeekStrip trained={trained} todayIndex={weekdayIndex(now, timeZone)} />
          </ListSection>

          {insights.length > 0 && (
            <ListSection
              title="Insights"
              action={
                <Link href="/insights#insights" className="font-medium text-fg hover:text-fg-muted">
                  More
                </Link>
              }
            >
              <InsightList insights={insights} />
            </ListSection>
          )}

          <ListSection
            title="Recent"
            action={
              <Link href="/workouts" className="font-medium text-fg hover:text-fg-muted">
                View all
              </Link>
            }
          >
            <ListGroup>
              {recent.map((item) => (
                <ListRow
                  key={item.id}
                  href={`/workouts/${item.id}`}
                  title={item.name}
                  subtitle={[
                    formatDayLabel(item.date, now, timeZone),
                    item.location,
                    item.durationMin ? `${item.durationMin} min` : plural(item.setCount, "set"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  trailing={
                    // The rise marks a workout with records; the count is
                    // for screen readers only.
                    item.prCount > 0 && (
                      <span
                        role="img"
                        className="flex shrink-0 text-accent"
                        aria-label={plural(item.prCount, "record")}
                      >
                        <RecordRise className="size-4" aria-hidden />
                      </span>
                    )
                  }
                />
              ))}
            </ListGroup>
          </ListSection>
        </>
      )}
    </div>
  );
}
