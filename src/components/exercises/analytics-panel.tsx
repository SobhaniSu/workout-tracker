"use client";

// Owns the time-range + metric state. One filter row scopes both charts.
// Range switching is instant: the full session series ships once and the
// same tested lib functions (filterByRange, bucketSessions) run client-side.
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
import { Card } from "@/components/ui/card";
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

export function AnalyticsPanel({ sessions }: { sessions: SessionPointDTO[] }) {
  const measured = useMemo(() => toMeasured(sessions), [sessions]);
  const [range, setRange] = useState<TimeRange>(() => {
    const now = new Date();
    return filterByRange(measured, "3m", now).length >= 2 ? "3m" : "all";
  });
  const [metric, setMetric] = useState<VolumeMetric>("volumeKg");

  const now = useMemo(() => new Date(), []);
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
    () => bucketSessions(filtered, bucketPeriodFor(range)),
    [filtered, range],
  );

  const longRange = range === "1y" || range === "all";
  const sparse = filtered.length < 2;
  const hasWeightData = strengthPoints.some((point) => point.weight !== null);

  return (
    <div className="space-y-4">
      <Segmented
        options={TIME_RANGES}
        value={range}
        onChange={setRange}
        ariaLabel="Time range"
      />

      {hasWeightData && (
        <Card className="p-5">
          <div className="mb-1 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Strength</h2>
            <span className="text-xs text-fg-subtle">kg</span>
          </div>
          {sparse ? (
            <SparseNotice />
          ) : (
            <StrengthChart points={strengthPoints} longRange={longRange} />
          )}
        </Card>
      )}

      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight">Training volume</h2>
          <Segmented
            options={VOLUME_METRICS}
            value={metric}
            onChange={setMetric}
            ariaLabel="Volume metric"
          />
        </div>
        {sparse ? <SparseNotice /> : <VolumeChart buckets={buckets} metric={metric} />}
      </Card>
    </div>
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
