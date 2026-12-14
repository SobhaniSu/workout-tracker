import { CalendarDays, Dumbbell, Flame, Trophy } from "lucide-react";
import Link from "next/link";
import { InsightsStrip } from "@/components/dashboard/insights-strip";
import { StatCard } from "@/components/dashboard/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StartWorkoutLauncher } from "@/components/workout/start-workout-sheet";
import { WorkoutListItem } from "@/components/workout/workout-list-item";
import { mondayOf } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { weeklyStreak } from "@/lib/streak";
import { zonedParts } from "@/lib/timezone";
import { getDashboardInsights } from "@/server/services/analytics";
import { getOwnerUser } from "@/server/services/user";
import { getUserTimeZone } from "@/server/timezone";
import {
  getStartSources,
  getWorkoutHistory,
} from "@/server/services/workouts";

// Reads live data on every request — must not be prerendered at build time.
export const dynamic = "force-dynamic";

function greeting(hour: number): string {
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage() {
  const now = new Date();
  // The server runs in UTC; greeting, "today" and week boundaries follow the
  // zone the user's browser reports (lib/timezone.ts).
  const [user, timeZone] = await Promise.all([getOwnerUser(), getUserTimeZone()]);
  const completedWhere = {
    userId: user.id,
    completedAt: { not: null },
    deletedAt: null,
  } as const;

  const [
    sources,
    recent,
    insights,
    totalWorkouts,
    weekWorkouts,
    prCount,
    workoutDates,
  ] = await Promise.all([
    getStartSources(),
    getWorkoutHistory(3),
    getDashboardInsights(),
    prisma.workout.count({ where: completedWhere }),
    prisma.workout.count({
      where: { ...completedWhere, date: { gte: mondayOf(now, timeZone) } },
    }),
    prisma.personalRecord.count({
      where: { userId: user.id, isBaseline: false },
    }),
    prisma.workout.findMany({ where: completedWhere, select: { date: true } }),
  ]);

  const streak = weeklyStreak(
    workoutDates.map((workout) => workout.date),
    now,
    timeZone,
  );

  const today = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  }).format(now);

  return (
    <>
      <PageHeader
        title={`${greeting(zonedParts(now, timeZone).hour)}, ${user.name}`}
        description={today}
      />

      <div className="mb-6">
        <StartWorkoutLauncher sources={sources} variant="hero" />
      </div>

      <InsightsStrip insights={insights} />

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard
          icon={Dumbbell}
          label="This week"
          value={String(weekWorkouts)}
          hint="workouts"
        />
        <StatCard
          icon={Flame}
          label="Streak"
          value={String(streak)}
          hint={streak === 1 ? "week in a row" : "weeks in a row"}
        />
        <StatCard
          icon={CalendarDays}
          label="All time"
          value={String(totalWorkouts)}
          hint="workouts logged"
        />
        <StatCard
          icon={Trophy}
          label="Records"
          value={String(prCount)}
          hint="records broken"
        />
      </div>

      {recent.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="No workouts yet"
          description="Start your first session above — your recent workouts, volume, and records will appear here."
        />
      ) : (
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-xs font-medium tracking-wide text-fg-subtle uppercase">
              Recent workouts
            </h2>
            <Link
              href="/workouts"
              className="text-xs font-medium text-accent hover:text-accent-hover"
            >
              View all
            </Link>
          </div>
          <div className="space-y-2">
            {recent.map((item) => (
              <WorkoutListItem key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
