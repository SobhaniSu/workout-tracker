"use client";

// Month-grouped training journal. Renders a union of event kinds — new kinds
// (body metrics, photos, goals) become new cases in EventCard, nothing else
// changes. Long histories collapse behind "Show earlier months".
import { MapPin, Trophy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { PR_TYPE_LABELS } from "@/lib/constants";
import { formatLongDate } from "@/lib/dates";
import { formatVolumeKg, plural } from "@/lib/utils";
import type { TimelineEventDTO, TimelineMonthDTO } from "@/types/analytics";

const INITIAL_MONTHS = 4;

function WorkoutEvent({ event }: { event: TimelineEventDTO }) {
  const dateLabel = formatLongDate(event.date);
  return (
    <div className="relative">
      <span
        className="absolute top-5 -left-[1.72rem] size-2.5 rounded-full border-2 border-bg bg-border-strong"
        aria-hidden="true"
      />
      <p className="pb-1.5 text-xs text-fg-subtle">{dateLabel}</p>
      <Link
        href={`/workouts/${event.id}`}
        className="block rounded-card border border-border bg-surface px-4 py-3.5 transition-colors hover:border-border-strong"
      >
        <span className="flex items-center justify-between gap-3">
          <span className="truncate text-sm font-semibold tracking-tight">
            {event.name}
          </span>
          <span className="shrink-0 text-sm font-medium text-fg-muted tabular-nums">
            {formatVolumeKg(event.volumeKg)}
          </span>
        </span>
        <span className="mt-0.5 block text-xs text-fg-muted">
          {plural(event.exerciseCount, "exercise")} · {plural(event.setCount, "set")}
          {event.durationMin ? ` · ${event.durationMin} min` : ""}
        </span>
        {event.location && (
          <span className="mt-1 flex items-center gap-1 text-xs text-fg-subtle">
            <MapPin className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{event.location}</span>
          </span>
        )}
        {event.prs.length > 0 && (
          <span className="mt-2 flex flex-wrap gap-1.5">
            {event.prs.slice(0, 3).map((pr, index) => (
              <Badge key={index} variant="accent" className="gap-1">
                <Trophy className="size-3" />
                {pr.exerciseName} · {PR_TYPE_LABELS[pr.type]}
              </Badge>
            ))}
            {event.prs.length > 3 && <Badge>+{event.prs.length - 3} more</Badge>}
          </span>
        )}
        {event.notes && (
          <span className="mt-2 block text-xs text-fg-subtle italic">
            {event.notes}
          </span>
        )}
      </Link>
    </div>
  );
}

function EventCard({ event }: { event: TimelineEventDTO }) {
  switch (event.kind) {
    case "workout":
      return <WorkoutEvent event={event} />;
  }
}

export function TimelineView({ months }: { months: TimelineMonthDTO[] }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? months : months.slice(0, INITIAL_MONTHS);

  return (
    <div className="space-y-10">
      {visible.map((month) => (
        <section key={month.label}>
          <h2 className="mb-4 flex items-baseline justify-between text-xs font-medium tracking-wide text-fg-subtle uppercase">
            <span>
              {month.label} · {plural(month.workouts, "workout")}
            </span>
            <span className="tabular-nums">{formatVolumeKg(month.volumeKg)}</span>
          </h2>
          <div className="ml-1 space-y-5 border-l border-border pl-6">
            {month.events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      ))}

      {!showAll && months.length > INITIAL_MONTHS && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="w-full rounded-card border border-dashed border-border-strong py-3 text-sm font-medium text-fg-muted hover:bg-surface hover:text-fg"
        >
          Show {months.length - INITIAL_MONTHS} earlier months
        </button>
      )}
    </div>
  );
}
