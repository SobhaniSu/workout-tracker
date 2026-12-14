"use client";

// The whole workout at a glance (v1.6, the logger's list view): every
// exercise as one row — done ones with their sets and the change vs last
// time, the current one marked, the rest with today's aim. A row opens that
// exercise in the focus view. Adding exercises lives here.
import { Check, CircleDashed, Dumbbell, Plus } from "lucide-react";
import { ListGroup, ListRow, ListSection } from "@/components/ui/list";
import {
  entryChange,
  entryProgress,
  isEntryDone,
  lastLabel,
  loggedLabel,
  targetLabel,
} from "@/lib/logger-view";
import { plural } from "@/lib/utils";
import type { EntryDTO } from "@/types/workout";
import { ChangeLabel } from "./change-label";

function detail(entry: EntryDTO): string {
  const { done, total } = entryProgress(entry);
  const superset = entry.supersetGroup !== null ? "Superset · " : "";
  if (total === 0) return `${superset}No sets yet`;
  if (isEntryDone(entry)) return superset + loggedLabel(entry);
  if (done > 0) return `${superset}${done} of ${total} sets · ${loggedLabel(entry)}`;
  const target = targetLabel(entry);
  const last = lastLabel(entry);
  return `${superset}${plural(total, "set")}${target ? ` · aim ${target}` : last ? ` · last ${last}` : ""}`;
}

export function WorkoutOverview({
  entries,
  currentId,
  onOpen,
  onAdd,
}: {
  entries: EntryDTO[];
  currentId: string | null;
  onOpen: (entryId: string) => void;
  onAdd: () => void;
}) {
  const doneCount = entries.filter(isEntryDone).length;

  return (
    <ListSection
      title="Exercises"
      action={entries.length > 0 && `${doneCount} of ${entries.length} done`}
    >
      {entries.length > 0 && (
        <ListGroup className="mb-3">
          {entries.map((entry) => {
            const done = isEntryDone(entry);
            const current = !done && entry.id === currentId;
            const change = done ? entryChange(entry) : null;
            return (
              <ListRow
                key={entry.id}
                onClick={() => onOpen(entry.id)}
                icon={done ? Check : current ? Dumbbell : CircleDashed}
                tone={done ? "positive" : current ? "accent" : "neutral"}
                title={entry.exercise.name}
                subtitle={<span className="tabular-nums">{detail(entry)}</span>}
                trailing={change && <ChangeLabel change={change} />}
              />
            );
          })}
        </ListGroup>
      )}
      <ListGroup>
        <ListRow onClick={onAdd} icon={Plus} tone="accent" title="Add exercise" chevron={false} />
      </ListGroup>
    </ListSection>
  );
}
