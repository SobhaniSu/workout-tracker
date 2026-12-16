"use client";

// Single-series bars: ≤24px thick, rounded data-end, square baseline,
// per-mark hover with a lift. No legend — the metric switcher names it.
// Bars are neutral; only the most recent bar with data is bronze (the
// period may run on past today, so it isn't simply the last bucket).
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { VolumeBucket } from "@/lib/analytics/time-buckets";
import { ChartTooltipCard } from "./chart-tooltip";

/** "sessions" counts workouts on the Progress tab; the exercise page doesn't offer it. */
export type VolumeMetric = "volumeKg" | "sets" | "reps" | "sessions";

export const VOLUME_METRICS: { value: VolumeMetric; label: string }[] = [
  { value: "volumeKg", label: "Volume" },
  { value: "sets", label: "Sets" },
  { value: "reps", label: "Reps" },
];

const METRIC_UNITS: Record<VolumeMetric, [one: string, many: string]> = {
  volumeKg: ["kg", "kg"],
  sets: ["set", "sets"],
  reps: ["rep", "reps"],
  sessions: ["workout", "workouts"],
};

/** "4,200" — or "4.2k" on an axis that reaches 10,000, so every tick reads alike. */
function axisFormatter(max: number): (value: number) => string {
  return max >= 10_000
    ? (value) => (value === 0 ? "0" : `${Number((value / 1000).toFixed(1))}k`)
    : (value) => value.toLocaleString("en-GB");
}

const AXIS_TICK = {
  fill: "var(--color-fg-subtle)",
  fontSize: 11,
} as const;

const BAR = "var(--color-fg-muted)";
const LATEST_BAR = "var(--color-chart-1)";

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
  const value = Math.round(bucket[metric]);
  return (
    <ChartTooltipCard
      title={bucket.label}
      rows={[
        {
          key: metric,
          label: METRIC_UNITS[metric][value === 1 ? 0 : 1],
          value: value.toLocaleString("en-GB"),
          color: "var(--color-fg-muted)",
        },
      ]}
    />
  );
}

export function VolumeChart({
  buckets,
  metric,
  ariaLabel = "Training volume chart over time. Values are listed in the session history below.",
}: {
  buckets: VolumeBucket[];
  metric: VolumeMetric;
  ariaLabel?: string;
}) {
  const latest = buckets.findLastIndex((bucket) => bucket[metric] > 0);

  return (
    <div className="h-56 w-full" role="img" aria-label={ariaLabel}>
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
            allowDecimals={false}
            tickFormatter={axisFormatter(Math.max(0, ...buckets.map((bucket) => bucket[metric])))}
          />
          <Tooltip
            content={(props: TooltipProps) => (
              <VolumeTooltip {...props} metric={metric} />
            )}
            cursor={false}
          />
          <Bar
            dataKey={metric}
            fill={BAR}
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            activeBar={{ fill: "var(--color-fg)" }}
            isAnimationActive={false}
          >
            {buckets.map((bucket, index) => (
              <Cell
                key={`${bucket.label}-${index}`}
                fill={index === latest ? LATEST_BAR : BAR}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
