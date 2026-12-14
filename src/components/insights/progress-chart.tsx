"use client";

// The period's training as bars — days for a month, weeks for a quarter,
// months for a year (bucketed on the server, in the user's zone). Same
// chart as the exercise page, plus a workouts count.
import { useState } from "react";
import { VolumeChart, type VolumeMetric } from "@/components/charts/volume-chart";
import { ListGroup } from "@/components/ui/list";
import { Segmented } from "@/components/ui/segmented";
import type { ProgressBucketDTO } from "@/types/analytics";

const METRICS = [
  { value: "volumeKg", label: "Volume" },
  { value: "sets", label: "Sets" },
  { value: "sessions", label: "Workouts" },
] as const satisfies readonly { value: VolumeMetric; label: string }[];

const PER: Record<"day" | "week" | "month", string> = {
  day: "Per day",
  week: "Per week",
  month: "Per month",
};

export function ProgressChart({
  buckets,
  per,
}: {
  buckets: ProgressBucketDTO[];
  per: keyof typeof PER;
}) {
  const [metric, setMetric] = useState<(typeof METRICS)[number]["value"]>("volumeKg");

  return (
    <ListGroup className="p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-[0.9375rem] font-semibold">{PER[per]}</h3>
        <Segmented options={METRICS} value={metric} onChange={setMetric} ariaLabel="Chart metric" />
      </div>
      <VolumeChart
        buckets={buckets}
        metric={metric}
        ariaLabel={`Training ${PER[per].toLowerCase()} this period.`}
      />
    </ListGroup>
  );
}
