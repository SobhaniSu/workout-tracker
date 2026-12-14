import { Sparkles, Target } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InsightsStrip } from "@/components/dashboard/insights-strip";
import { ReviewSwitcher } from "@/components/insights/review-switcher";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { formatWeight } from "@/lib/utils";
import {
  getInsightFeed,
  getTrainingReview,
  getUpcomingRecommendations,
} from "@/server/services/analytics";

export const metadata: Metadata = { title: "Progress" };
export const dynamic = "force-dynamic";

const ACTION_LABELS: Record<string, string> = {
  increase: "Add weight",
  "add-rep": "Add a rep",
  repeat: "Repeat",
  reduce: "Deload",
  maintain: "Maintain",
};

export default async function InsightsPage() {
  const [feed, recommendations, month, quarter, year] = await Promise.all([
    getInsightFeed(),
    getUpcomingRecommendations(),
    getTrainingReview("month"),
    getTrainingReview("quarter"),
    getTrainingReview("year"),
  ]);

  const hasData =
    feed.length > 0 || recommendations.length > 0 || month.workouts > 0;

  return (
    <>
      <PageHeader
        title="Progress"
        description="What your training data is telling you"
      />

      {!hasData ? (
        <EmptyState
          icon={Sparkles}
          title="No insights yet"
          description="Log a few workouts (or import your history) and this page becomes your training overview — trends, plateaus, balance, and next-session targets."
        />
      ) : (
        <div className="space-y-8">
          <InsightsStrip insights={feed} title="Highlights" />

          {recommendations.length > 0 && (
            <section>
              <h2 className="mb-3 text-xs font-medium tracking-wide text-fg-subtle uppercase">
                Next session targets
              </h2>
              <div className="overflow-hidden rounded-card border border-border bg-surface">
                {recommendations.map((rec, index) => (
                  <Link
                    key={rec.exerciseId}
                    href={`/exercises/${rec.exerciseId}`}
                    className={
                      "flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2/50" +
                      (index > 0 ? " border-t border-border" : "")
                    }
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {rec.name}
                      </span>
                      <span className="block truncate text-xs text-fg-subtle">
                        {rec.reason}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="hidden text-xs text-fg-subtle sm:inline">
                        {rec.daysSince === 0
                          ? "today"
                          : `${rec.daysSince}d ago`}
                      </span>
                      <span className="flex items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 py-1 text-sm font-medium text-accent tabular-nums">
                        <Target className="size-3.5" />
                        {rec.targetWeightKg !== null
                          ? `${formatWeight(rec.targetWeightKg)} kg × ${rec.targetReps}`
                          : `${rec.targetReps} reps`}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
              <p className="mt-2 text-xs text-fg-subtle">
                {ACTION_LABELS.increase}, {ACTION_LABELS["add-rep"].toLowerCase()},{" "}
                {ACTION_LABELS.repeat.toLowerCase()} — every target comes from
                the same deterministic engine that prefills your workouts.
              </p>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-xs font-medium tracking-wide text-fg-subtle uppercase">
              Review
            </h2>
            <ReviewSwitcher reviews={{ month, quarter, year }} />
          </section>
        </div>
      )}
    </>
  );
}
