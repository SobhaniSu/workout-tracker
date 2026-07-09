"use client";

// Top-set weight and estimated 1RM share one axis (both kg) — two validated
// series colors, 2px lines, surface-ringed markers, crosshair tooltip.
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatWeight } from "@/lib/utils";
import { ChartTooltipCard } from "./chart-tooltip";

export type StrengthPoint = {
  t: number;
  weight: number | null;
  e1rm: number | null;
};

const SERIES = {
  weight: { label: "Top set", color: "var(--color-accent)" },
  e1rm: { label: "Est. 1RM", color: "var(--color-chart-2)" },
} as const;

const AXIS_TICK = {
  fill: "var(--color-fg-subtle)",
  fontSize: 11,
} as const;

function formatTick(ms: number, longRange: boolean): string {
  const date = new Date(ms);
  if (longRange) {
    return `${date.toLocaleDateString("en-GB", { month: "short" })} ’${String(date.getFullYear()).slice(2)}`;
  }
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Month-start ticks for long ranges — even day-based ticks repeat labels. */
function monthTicks(points: StrengthPoint[]): number[] {
  if (points.length === 0) return [];
  const min = points[0].t;
  const max = points[points.length - 1].t;
  const cursor = new Date(min);
  cursor.setDate(1);
  cursor.setHours(0, 0, 0, 0);
  if (cursor.getTime() < min) cursor.setMonth(cursor.getMonth() + 1);
  const ticks: number[] = [];
  while (cursor.getTime() <= max) {
    ticks.push(cursor.getTime());
    cursor.setMonth(cursor.getMonth() + 1);
  }
  const step = Math.max(1, Math.ceil(ticks.length / 6));
  return ticks.filter((_, index) => index % step === 0);
}

type TooltipProps = {
  active?: boolean;
  label?: number;
  payload?: readonly { dataKey?: string | number; value?: unknown }[];
};

function StrengthTooltip({ active, label, payload }: TooltipProps) {
  if (!active || !payload || payload.length === 0 || typeof label !== "number") {
    return null;
  }
  const rows = payload
    .filter((item) => typeof item.value === "number")
    .map((item) => {
      const key = item.dataKey === "weight" ? "weight" : "e1rm";
      return {
        key,
        label: SERIES[key].label,
        value: `${formatWeight(Math.round((item.value as number) * 10) / 10)} kg`,
        color: SERIES[key].color,
      };
    });
  return (
    <ChartTooltipCard
      title={new Date(label).toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      })}
      rows={rows}
    />
  );
}

export function StrengthChart({
  points,
  longRange,
}: {
  points: StrengthPoint[];
  longRange: boolean;
}) {
  const showDots = points.length <= 14;
  return (
    <>
      <div className="mb-2 flex items-center justify-end gap-4">
        {Object.values(SERIES).map((series) => (
          <span
            key={series.label}
            className="flex items-center gap-1.5 text-xs text-fg-muted"
          >
            <span
              className="inline-block h-0.5 w-4 rounded-full"
              style={{ background: series.color }}
              aria-hidden="true"
            />
            {series.label}
          </span>
        ))}
      </div>
      <div
        className="h-56 w-full"
        role="img"
        aria-label="Strength progression chart: top set weight and estimated one-rep max over time. Values are listed in the session history below."
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={points}
            margin={{ top: 6, right: 8, bottom: 0, left: -12 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--color-border)"
              strokeWidth={1}
            />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(value: number) => formatTick(value, longRange)}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              {...(longRange
                ? { ticks: monthTicks(points) }
                : { tickCount: 5, minTickGap: 40 })}
            />
            <YAxis
              domain={["auto", "auto"]}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              tickCount={4}
              tickFormatter={(value: number) => value.toLocaleString("en-GB")}
            />
            <Tooltip
              content={<StrengthTooltip />}
              cursor={{ stroke: "var(--color-border-strong)", strokeWidth: 1 }}
            />
            <Line
              dataKey="weight"
              stroke={SERIES.weight.color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              connectNulls
              dot={
                showDots
                  ? {
                      r: 3.5,
                      fill: SERIES.weight.color,
                      stroke: "var(--color-surface)",
                      strokeWidth: 2,
                    }
                  : false
              }
              activeDot={{
                r: 4,
                stroke: "var(--color-surface)",
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
            <Line
              dataKey="e1rm"
              stroke={SERIES.e1rm.color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              connectNulls
              dot={
                showDots
                  ? {
                      r: 3.5,
                      fill: SERIES.e1rm.color,
                      stroke: "var(--color-surface)",
                      strokeWidth: 2,
                    }
                  : false
              }
              activeDot={{
                r: 4,
                stroke: "var(--color-surface)",
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
