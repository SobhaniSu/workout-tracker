"use client";

// Owns the time-range + metric state. One range picker (beside the
// "Progress" label) scopes both charts.
// Range switching is instant: the full session series ships once and the
// same tested lib functions (filterByRange, bucketSessions) run client-side.
// The zone and "now" come from the server, so weeks and months match the
// rest of the page and the server render agrees with the browser.
import { useMemo, useState } from "react";
import {
  StrengthChart,
  type StrengthPoint,
} from "@/components/charts/strength-chart";
import {
  VOLUME_METRICS,
  VolumeChart,
  type VolumeMetric,
} from "@/components/charts/volume-chart";
import { ListGroup, ListSection } from "@/components/ui/list";
import { Segmented } from "@/components/ui/segmented";
import {
  bucketPeriodFor,
  bucketSessions,
  filterByRange,
  TIME_RANGES,
  type TimeRange,
} from "@/lib/analytics/time-buckets";
import type { MeasuredSession } from "@/lib/analytics/types";
import type { SessionPointDTO } from "@/types/analytics";

function toMeasured(sessions: SessionPointDTO[]): MeasuredSession[] {
  return sessions.map((session) => ({
    date: new Date(session.date),
    sets: session.sets,
    metrics: {
      volumeKg: session.volumeKg,
      topWeightKg: session.topWeightKg,
      bestE1rm: session.bestE1rm,
      topReps: session.topReps,
      totalReps: session.totalReps,
      workingSets: session.workingSets,
    },
  }));
}

export function AnalyticsPanel({
  sessions,
  timeZone,
  nowMs,
}: {
  sessions: SessionPointDTO[];
  timeZone: string;
  nowMs: number;
}) {
  const measured = useMemo(() => toMeasured(sessions), [sessions]);
  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const [range, setRange] = useState<TimeRange>(() =>
    filterByRange(measured, "3m", now).length >= 2 ? "3m" : "all",
  );
  const [metric, setMetric] = useState<VolumeMetric>("volumeKg");

  const filtered = useMemo(
    () => filterByRange(measured, range, now),
    [measured, range, now],
  );
  const strengthPoints = useMemo<StrengthPoint[]>(
    () =>
      filtered.map((session) => ({
        t: session.date.getTime(),
        weight: session.metrics.topWeightKg,
        e1rm: session.metrics.bestE1rm,
      })),
    [filtered],
  );
  const buckets = useMemo(
    () => bucketSessions(filtered, bucketPeriodFor(range), timeZone),
    [filtered, range, timeZone],
  );

  const longRange = range === "1y" || range === "all";
  const sparse = filtered.length < 2;
  const hasWeightData = strengthPoints.some((point) => point.weight !== null);

  return (
    <ListSection
      title="Progress"
      action={
        <Segmented options={TIME_RANGES} value={range} onChange={setRange} ariaLabel="Time range" />
      }
    >
      <div className="space-y-3">
        {hasWeightData && (
          <ListGroup className="p-4">
            <div className="mb-1 flex items-baseline justify-between">
              <h3 className="text-[0.9375rem] font-semibold">Strength</h3>
              <span className="text-xs text-fg-subtle">kg</span>
            </div>
            {sparse ? (
              <SparseNotice />
            ) : (
              <StrengthChart points={strengthPoints} longRange={longRange} timeZone={timeZone} />
            )}
          </ListGroup>
        )}

        <ListGroup className="p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-[0.9375rem] font-semibold">Training volume</h3>
            <Segmented
              options={VOLUME_METRICS}
              value={metric}
              onChange={setMetric}
              ariaLabel="Volume metric"
            />
          </div>
          {sparse ? <SparseNotice /> : <VolumeChart buckets={buckets} metric={metric} />}
        </ListGroup>
      </div>
    </ListSection>
  );
}

function SparseNotice() {
  return (
    <div className="flex h-56 items-center justify-center">
      <p className="text-sm text-fg-subtle">
        Not enough sessions in this range — try a longer one.
      </p>
    </div>
  );
}
