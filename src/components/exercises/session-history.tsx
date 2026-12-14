"use client";

// Every session of one exercise, newest first: the sets, the day and
// workout, and the change vs the session before. Rows open the workout page
// (all sets, records, notes). Rows arrive formatted from the server.
import { useState } from "react";
import { ListGroup, ListRow } from "@/components/ui/list";
import { ChangeLabel } from "@/components/workout/change-label";
import { SetsSummary } from "@/components/workout/sets-summary";
import type { ChangeDTO } from "@/types/workout";

export type HistoryRow = {
  workoutId: string;
  /** "50 kg × 6, 5, 5" */
  summary: string;
  /** "Mon 14 Dec · Shoulder Arms" */
  detail: string;
  change: ChangeDTO;
};

const INITIAL_COUNT = 8;

export function SessionHistory({ rows }: { rows: HistoryRow[] }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? rows : rows.slice(0, INITIAL_COUNT);

  return (
    <ListGroup>
      {visible.map((row) => (
        <ListRow
          key={row.workoutId}
          href={`/workouts/${row.workoutId}`}
          title={
            <span className="tabular-nums">
              <SetsSummary text={row.summary} />
            </span>
          }
          subtitle={row.detail}
          trailing={<ChangeLabel change={row.change} />}
        />
      ))}
      {!showAll && rows.length > INITIAL_COUNT && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="w-full border-t border-border px-4 py-3 text-sm font-medium text-accent hover:bg-surface-2/60"
        >
          Show all {rows.length} sessions
        </button>
      )}
    </ListGroup>
  );
}
