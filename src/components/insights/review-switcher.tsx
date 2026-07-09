"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { formatVolumeKg } from "@/lib/utils";
import type { ReviewPeriod, TrainingReviewDTO } from "@/server/services/analytics";

const PERIODS = [
  { value: "month", label: "Month" },
  { value: "quarter", label: "Quarter" },
  { value: "year", label: "Year" },
] as const;

function Delta({ current, previous }: { current: number; previous: number }) {
  const diff = current - previous;
  if (diff === 0 || previous === 0) return null;
  return (
    <span
      className={
        diff > 0 ? "text-xs text-success tabular-nums" : "text-xs text-fg-subtle tabular-nums"
      }
    >
      {diff > 0 ? "+" : "−"}
      {Math.abs(diff) > 999 ? `${Math.round(Math.abs(diff) / 100) / 10}k` : Math.abs(diff)}
    </span>
  );
}

export function ReviewSwitcher({
  reviews,
}: {
  reviews: Record<ReviewPeriod, TrainingReviewDTO>;
}) {
  const [period, setPeriod] = useState<ReviewPeriod>("month");
  const review = reviews[period];

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">{review.label}</h2>
          <p className="text-xs text-fg-subtle">vs {review.previousLabel}</p>
        </div>
        <Segmented
          options={PERIODS}
          value={period}
          onChange={setPeriod}
          ariaLabel="Review period"
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          {
            label: "Workouts",
            value: String(review.workouts),
            delta: <Delta current={review.workouts} previous={review.previous.workouts} />,
          },
          {
            label: "Volume",
            value: formatVolumeKg(review.volumeKg),
            delta: <Delta current={review.volumeKg} previous={review.previous.volumeKg} />,
          },
          {
            label: "Records",
            value: String(review.prCount),
            delta: <Delta current={review.prCount} previous={review.previous.prCount} />,
          },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl bg-surface-2 px-3 py-2.5">
            <p className="text-xs text-fg-subtle">{stat.label}</p>
            <p className="mt-0.5 flex items-baseline gap-1.5 text-base font-semibold tracking-tight tabular-nums">
              {stat.value} {stat.delta}
            </p>
          </div>
        ))}
      </div>

      {(review.mostTrained || review.mostImproved) && (
        <div className="mt-4 space-y-1 text-sm text-fg-muted">
          {review.mostImproved && (
            <p>
              Most improved:{" "}
              <span className="font-medium text-fg">
                {review.mostImproved.name}
              </span>{" "}
              <span className="text-success">+{review.mostImproved.pct}%</span>
            </p>
          )}
          {review.mostTrained && (
            <p>
              Most trained:{" "}
              <span className="font-medium text-fg">{review.mostTrained.name}</span>{" "}
              · {review.mostTrained.sessions} sessions
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
