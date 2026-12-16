"use client";

// The training journal in the quiet-lists style: one grouped list per month,
// a date column per workout. Renders a union of event kinds — new kinds
// (body metrics, photos, goals) become new cases in EventRow. Months arrive
// a page at a time (server/services/analytics.ts getTimeline).
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { RecordRise } from "@/components/brand/mark";
import { ListGroup, ListRow, ListSection } from "@/components/ui/list";
import { plural } from "@/lib/utils";
import { loadEarlierTimelineAction } from "@/server/actions/timeline";
import type { TimelineEventDTO, TimelineMonthDTO, TimelinePageDTO } from "@/types/analytics";

function WorkoutRow({ event }: { event: TimelineEventDTO }) {
  const details = [
    plural(event.exerciseCount, "exercise"),
    event.durationMin ? `${event.durationMin} min` : plural(event.setCount, "set"),
    event.location,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ListRow
      href={`/workouts/${event.id}`}
      leading={
        <span className="flex flex-col items-center leading-none">
          <span className="text-[0.6875rem] text-fg-muted">{event.weekday}</span>
          <span className="mt-1 text-[1.0625rem] font-semibold tabular-nums">
            {event.dayOfMonth}
          </span>
        </span>
      }
      title={event.name}
      subtitle={
        <>
          {details}
          {event.notes && <span className="mt-0.5 block truncate italic">{event.notes}</span>}
        </>
      }
      trailing={
        // The rise marks a workout with records; the count is for screen
        // readers only.
        event.prCount > 0 && (
          <span
            role="img"
            className="flex shrink-0 text-accent"
            aria-label={plural(event.prCount, "record")}
          >
            <RecordRise className="size-4" aria-hidden />
          </span>
        )
      }
    />
  );
}

function EventRow({ event }: { event: TimelineEventDTO }) {
  switch (event.kind) {
    case "workout":
      return <WorkoutRow event={event} />;
  }
}

/** Appends a page; a month already shown (same key) absorbs its events. */
function appendMonths(
  current: TimelineMonthDTO[],
  next: TimelineMonthDTO[],
): TimelineMonthDTO[] {
  const merged = [...current];
  for (const month of next) {
    const index = merged.findIndex((m) => m.key === month.key);
    if (index === -1) {
      merged.push(month);
      continue;
    }
    const seen = new Set(merged[index].events.map((e) => e.id));
    const fresh = month.events.filter((e) => !seen.has(e.id));
    merged[index] = {
      ...merged[index],
      workouts: merged[index].workouts + fresh.length,
      events: [...merged[index].events, ...fresh],
    };
  }
  return merged;
}

export function TimelineView({ initial }: { initial: TimelinePageDTO }) {
  const [months, setMonths] = useState(initial.months);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadEarlier() {
    if (!cursor) return;
    setLoading(true);
    setError(null);
    const result = await loadEarlierTimelineAction({ cursor, timeZone: initial.timeZone });
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMonths((current) => appendMonths(current, result.data.months));
    setCursor(result.data.nextCursor);
  }

  return (
    <div>
      {months.map((month) => (
        <ListSection
          key={month.key}
          title={month.label}
          action={plural(month.workouts, "workout")}
        >
          <ListGroup>
            {month.events.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </ListGroup>
        </ListSection>
      ))}

      {error && <p className="mb-3 text-center text-sm text-danger">{error}</p>}

      {cursor && (
        <button
          type="button"
          onClick={() => void loadEarlier()}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-card bg-surface py-3 text-sm font-medium text-fg transition-colors hover:bg-surface-2 disabled:text-fg-muted"
        >
          {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {loading ? "Loading…" : "Show earlier months"}
        </button>
      )}
    </div>
  );
}
