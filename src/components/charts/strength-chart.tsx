"use client";

// Top-set weight and estimated 1RM share one axis (both kg) — two validated
// series colors (chart-1/chart-2 in globals.css), 2px lines, surface-ringed
// markers, crosshair tooltip. The estimate is dashed: a second encoding
// besides colour, and honest about being derived.
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { monthTicks } from "@/lib/analytics/time-buckets";
import { formatDayMonth, formatMonthShortYear, formatWeekdayDate } from "@/lib/dates";
import { formatWeight } from "@/lib/utils";
import { ChartTooltipCard, SeriesKey } from "./chart-tooltip";

export type StrengthPoint = {
  t: number;
  weight: number | null;
  e1rm: number | null;
};

const SERIES = {
  weight: { label: "Top set", color: "var(--color-chart-1)", dashed: false },
  e1rm: { label: "Est. 1RM", color: "var(--color-chart-2)", dashed: true },
} as const;

const E1RM_DASH = "5 4";

const AXIS_TICK = {
  fill: "var(--color-fg-subtle)",
  fontSize: 11,
} as const;

// Labels and ticks in the user's zone (passed from the server page), so the
// chart's days match the history rows below it.
function formatTick(ms: number, longRange: boolean, timeZone: string): string {
  return longRange
    ? formatMonthShortYear(new Date(ms), timeZone)
    : formatDayMonth(new Date(ms), timeZone);
}


type TooltipProps = {
  active?: boolean;
  label?: number;
  payload?: readonly { dataKey?: string | number; value?: unknown }[];
};

function StrengthTooltip({ active, label, payload, timeZone }: TooltipProps & { timeZone: string }) {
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
        dashed: SERIES[key].dashed,
      };
    });
  return (
    <ChartTooltipCard
      title={formatWeekdayDate(new Date(label), timeZone)}
      rows={rows}
    />
  );
}

export function StrengthChart({
  points,
  longRange,
  timeZone,
}: {
  points: StrengthPoint[];
  longRange: boolean;
  timeZone: string;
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
            <SeriesKey color={series.color} dashed={series.dashed} width={16} />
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
              tickFormatter={(value: number) => formatTick(value, longRange, timeZone)}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              {...(longRange
                ? {
                    ticks:
                      points.length === 0
                        ? []
                        : monthTicks(points[0].t, points[points.length - 1].t, timeZone),
                  }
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
              content={<StrengthTooltip timeZone={timeZone} />}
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
              strokeDasharray={E1RM_DASH}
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
                      // Dots inherit the line's dash; keep their ring solid.
                      strokeDasharray: "none",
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
