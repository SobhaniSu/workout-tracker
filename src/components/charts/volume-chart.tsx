"use client";

// Single-series bars: ≤24px thick, rounded data-end, square baseline,
// per-mark hover with a lift. No legend — the metric switcher names it.
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { VolumeBucket } from "@/lib/analytics/time-buckets";
import { ChartTooltipCard } from "./chart-tooltip";

export type VolumeMetric = "volumeKg" | "sets" | "reps";

export const VOLUME_METRICS: { value: VolumeMetric; label: string }[] = [
  { value: "volumeKg", label: "Volume" },
  { value: "sets", label: "Sets" },
  { value: "reps", label: "Reps" },
];

const METRIC_LABEL: Record<VolumeMetric, string> = {
  volumeKg: "kg",
  sets: "sets",
  reps: "reps",
};

const AXIS_TICK = {
  fill: "var(--color-fg-subtle)",
  fontSize: 11,
} as const;

type TooltipProps = {
  active?: boolean;
  payload?: readonly { value?: unknown; payload?: VolumeBucket }[];
};

function VolumeTooltip({
  active,
  payload,
  metric,
}: TooltipProps & { metric: VolumeMetric }) {
  const bucket = payload?.[0]?.payload;
  if (!active || !bucket) return null;
  return (
    <ChartTooltipCard
      title={bucket.label}
      rows={[
        {
          key: metric,
          label: METRIC_LABEL[metric],
          value: Math.round(bucket[metric]).toLocaleString("en-GB"),
          color: "var(--color-accent)",
        },
      ]}
    />
  );
}

export function VolumeChart({
  buckets,
  metric,
}: {
  buckets: VolumeBucket[];
  metric: VolumeMetric;
}) {
  return (
    <div
      className="h-56 w-full"
      role="img"
      aria-label="Training volume chart over time. Values are listed in the session history below."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={buckets}
          margin={{ top: 6, right: 8, bottom: 0, left: -12 }}
          barCategoryGap="25%"
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--color-border)"
            strokeWidth={1}
          />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            tickCount={4}
            tickFormatter={(value: number) => value.toLocaleString("en-GB")}
          />
          <Tooltip
            content={(props: TooltipProps) => (
              <VolumeTooltip {...props} metric={metric} />
            )}
            cursor={false}
          />
          <Bar
            dataKey={metric}
            fill="var(--color-accent)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            activeBar={{ fill: "var(--color-accent-hover)" }}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
