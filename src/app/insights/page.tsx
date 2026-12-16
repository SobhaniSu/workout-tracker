import { CalendarRange, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import { RecordRise } from "@/components/brand/mark";
import { InsightList } from "@/components/dashboard/insight-list";
import { PeriodSwitcher } from "@/components/insights/period-switcher";
import { ProgressChart } from "@/components/insights/progress-chart";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup, ListRow, ListSection } from "@/components/ui/list";
import { PageHeader } from "@/components/ui/page-header";
import { ShowMore } from "@/components/ui/show-more";
import { formatCompactDate } from "@/lib/dates";
import { describeDelta, formatTonnes, parseProgressPeriod } from "@/lib/progress-review";
import { cn, plural } from "@/lib/utils";
import { getInsightFeed, getProgressReview } from "@/server/services/analytics";
import { getUserTimeZone } from "@/server/timezone";
import type { ProgressPeriod, ProgressReviewDTO } from "@/types/analytics";

export const metadata: Metadata = { title: "Progress" };
export const dynamic = "force-dynamic";

const BUCKET: Record<ProgressPeriod, "day" | "week" | "month"> = {
  month: "day",
  quarter: "week",
  year: "month",
};

const THIS: Record<ProgressPeriod, string> = {
  month: "this month",
  quarter: "this quarter",
  year: "this year",
};

const RECORDS_SHOWN = 5;

// Progress (v1.5 quiet lists): the period so far as the hero — against the
// same days of the previous period — then its training, records and the
// exercises moving up, and the full insight list Today links to.
export default async function ProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const period = parseProgressPeriod((await searchParams).period);
  const timeZone = await getUserTimeZone();
  const now = new Date();
  const [review, insights] = await Promise.all([
    getProgressReview(period, timeZone),
    getInsightFeed(timeZone),
  ]);

  const empty =
    review.workouts.current === 0 && review.workouts.previous === 0 && insights.length === 0;

  return (
    <div className="group/progress mx-auto max-w-2xl">
      <PageHeader title="Progress">
        <PeriodSwitcher period={period} />
      </PageHeader>

      <div className="transition-opacity duration-200 group-has-[[data-pending]]/progress:opacity-50">
        {empty ? (
          <EmptyState
            icon={CalendarRange}
            title={`No workouts ${THIS[period]} yet`}
            description="Log a workout, or import your history in Settings, and this page shows how the period is going: volume, records and the exercises moving up."
          />
        ) : (
          <>
            <Hero review={review} />

            {review.workouts.current > 0 && (
              <ListSection title="Training">
                <ProgressChart buckets={review.buckets} per={BUCKET[period]} />
              </ListSection>
            )}

            {review.recordRows.length > 0 && (
              // A list of bests to look back on, not a moment: neutral tiles.
              <ListSection title="Records" action={plural(review.records.current, "record")}>
                <ShowMore
                  initial={RECORDS_SHOWN}
                  moreLabel={`Show all ${review.recordRows.length}`}
                >
                  {review.recordRows.map((row) => (
                    <ListRow
                      key={row.key}
                      href={`/exercises/${row.exerciseId}`}
                      icon={RecordRise}
                      title={row.name}
                      subtitle={`${row.kind} · ${formatCompactDate(new Date(row.date), now, timeZone)}`}
                      trailing={
                        <span className="shrink-0 text-[0.9375rem] font-medium tabular-nums">
                          {row.value}
                        </span>
                      }
                    />
                  ))}
                </ShowMore>
              </ListSection>
            )}

            {review.movers.length > 0 && (
              <ListSection title="Moving up" action="Best set">
                <ListGroup>
                  {review.movers.map((mover) => (
                    <ListRow
                      key={mover.exerciseId}
                      href={`/exercises/${mover.exerciseId}`}
                      icon={TrendingUp}
                      title={mover.name}
                      subtitle={
                        <span className="tabular-nums">
                          {mover.from} → {mover.to}
                        </span>
                      }
                      trailing={
                        <span className="shrink-0 text-[0.9375rem] font-medium tabular-nums">
                          {mover.change}
                        </span>
                      }
                    />
                  ))}
                </ListGroup>
              </ListSection>
            )}

            {insights.length > 0 && (
              <ListSection id="insights" title="Insights">
                <InsightList insights={insights} />
              </ListSection>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Hero({ review }: { review: ProgressReviewDTO }) {
  const stats = [
    {
      label: "Workouts",
      value: String(review.workouts.current),
      delta: describeDelta(review.workouts, "count"),
    },
    {
      label: "Volume",
      value: formatTonnes(review.volumeKg.current),
      delta: describeDelta(review.volumeKg, "percent"),
    },
    {
      label: "Records",
      value: String(review.records.current),
      delta: describeDelta(review.records, "count"),
    },
  ];

  return (
    <div className="mb-7 rounded-card bg-surface px-5 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[0.9375rem] font-semibold">{review.title} so far</h2>
        <p className="text-[0.8125rem] text-fg-muted">vs {review.compareLabel}</p>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-3">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col">
            <dt className="order-2 text-[0.8125rem] text-fg-muted">{stat.label}</dt>
            <dd className="order-1 text-2xl leading-tight font-semibold tracking-tight tabular-nums">
              {stat.value}
            </dd>
            <dd
              className={cn(
                "order-3 mt-1 min-h-5 text-[0.8125rem] tabular-nums",
                stat.delta?.direction === "up" ? "font-medium text-fg" : "text-fg-muted",
              )}
            >
              {stat.delta?.label}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
