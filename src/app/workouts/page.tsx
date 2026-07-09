import { Dumbbell } from "lucide-react";
import type { Metadata } from "next";
import { TimelineView } from "@/components/timeline/timeline-view";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StartWorkoutLauncher } from "@/components/workout/start-workout-sheet";
import { getTimeline } from "@/server/services/analytics";
import { getStartSources } from "@/server/services/workouts";

export const metadata: Metadata = { title: "Timeline" };
export const dynamic = "force-dynamic";

export default async function TimelinePage() {
  const [sources, months] = await Promise.all([
    getStartSources(),
    getTimeline(),
  ]);

  return (
    <>
      <PageHeader title="Timeline" description="Your training journal">
        <StartWorkoutLauncher sources={sources} variant="button" />
      </PageHeader>

      {months.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="Nothing logged yet"
          description="Start your first workout — every session, record, and note lands here as a training journal."
        />
      ) : (
        <TimelineView months={months} />
      )}
    </>
  );
}
