import { Dumbbell } from "lucide-react";
import type { Metadata } from "next";
import { TimelineView } from "@/components/timeline/timeline-view";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StartWorkoutLauncher } from "@/components/workout/start-workout-sheet";
import { getTimeline } from "@/server/services/analytics";
import { getStartSources } from "@/server/services/workouts";
import { getUserTimeZone } from "@/server/timezone";

export const metadata: Metadata = { title: "Workouts" };
export const dynamic = "force-dynamic";

export default async function WorkoutsPage() {
  const timeZone = await getUserTimeZone();
  const [sources, page] = await Promise.all([getStartSources(), getTimeline(timeZone)]);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Workouts">
        <StartWorkoutLauncher sources={sources} variant="icon" />
      </PageHeader>

      {page.months.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="Your training journal starts here"
          description="Every session you finish, with its records and notes, shows up here by month."
        />
      ) : (
        <TimelineView initial={page} />
      )}
    </div>
  );
}
