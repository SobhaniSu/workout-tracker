"use client";

// The logger's main view (v1.6, "one exercise at a time"): the next set in
// big, thumb-sized cards, the exercise's sets below, and one button in the
// thumb zone that does what's next — log the set, move on, finish. Rest
// counts down right above it. The list view (workout-overview.tsx) is one
// tap away in the header.
import {
  Check,
  ChevronRight,
  EllipsisVertical,
  Flag,
  Minus,
  Plus,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ListGroup } from "@/components/ui/list";
import { Menu, MenuItem } from "@/components/ui/menu";
import {
  entryChange,
  entryProgress,
  isEntryDone,
  lastLabel,
  loggedLabel,
  nextSetIndex,
  primaryAction,
  setHeading,
  targetLabel,
} from "@/lib/logger-view";
import { cn, formatWeight, setTypeLabels } from "@/lib/utils";
import type { EntryDTO, SetDTO } from "@/types/workout";
import { ChangeLabel } from "./change-label";
import { RestPanel } from "./rest-timer";
import { SetRow } from "./set-row";
import type { RestState, SetValuePatch } from "./workout-reducer";

export type FocusHandlers = {
  onOpen: (entryId: string) => void;
  onSetValues: (entryId: string, setId: string, values: SetValuePatch) => void;
  onLogSet: (entryId: string, set: SetDTO) => void;
  onToggleEditSet: (setId: string) => void;
  onDeleteSet: (entryId: string, setId: string) => void;
  onCycleType: (entryId: string, set: SetDTO) => void;
  onAddSet: (entry: EntryDTO, type: "WORKING" | "WARMUP") => void;
  onReplace: (entryId: string) => void;
  onSupersetToggle: (entry: EntryDTO) => void;
  onNotes: (entryId: string, notes: string | null) => void;
  onRemove: (entry: EntryDTO) => void;
  onRestDismiss: () => void;
  onRestAdd: (seconds: number) => void;
  onFinish: () => void;
};

// ── Pieces ────────────────────────────────────────────────────────────

function ProgressStrip({
  entries,
  currentId,
  onOpen,
}: {
  entries: EntryDTO[];
  currentId: string;
  onOpen: (entryId: string) => void;
}) {
  return (
    <div className="mb-3 flex gap-1.5">
      {entries.map((entry) => {
        const { done, total } = entryProgress(entry);
        const current = entry.id === currentId;
        return (
          <button
            key={entry.id}
            type="button"
            onClick={() => onOpen(entry.id)}
            aria-label={`${entry.exercise.name}, ${done} of ${total} sets`}
            aria-current={current ? "step" : undefined}
            className="flex h-6 min-w-0 flex-1 items-center"
          >
            <span
              className={cn(
                "block w-full overflow-hidden rounded-full",
                current ? "h-1.5 bg-border-strong" : "h-1 bg-border",
              )}
            >
              <span
                className={cn(
                  "block h-full rounded-full transition-[width] duration-300",
                  isEntryDone(entry) ? "bg-success" : "bg-accent",
                )}
                style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** One big value with thumb-sized − / +; tap the number to type it. */
function ValueCard({
  label,
  value,
  display,
  unit,
  step,
  min,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  unit?: string;
  step: number;
  min: number;
  onChange: (next: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const round = (next: number) => Math.max(min, Math.round(next * 100) / 100);

  function commit() {
    setEditing(false);
    const parsed = Number(draft.replace(",", "."));
    if (draft.trim() !== "" && !Number.isNaN(parsed)) onChange(round(parsed));
  }

  const round44 =
    "flex size-11 items-center justify-center rounded-full bg-surface-2 text-fg active:bg-border-strong";

  return (
    <div className="rounded-card bg-surface px-3 pt-2.5 pb-3 text-center">
      <p className="text-xs text-fg-muted">{label}</p>
      {editing ? (
        <input
          autoFocus
          inputMode="decimal"
          aria-label={label}
          defaultValue={value === 0 ? "" : String(value)}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit();
          }}
          className="my-1 h-10 w-24 rounded-field border border-accent bg-bg text-center text-2xl font-semibold tabular-nums outline-none"
        />
      ) : (
        <button
          type="button"
          aria-label={`Type ${label.toLowerCase()}`}
          onClick={() => {
            setDraft(String(value));
            setEditing(true);
          }}
          className="my-1 h-10 text-[2rem] leading-none font-semibold tracking-tight tabular-nums"
        >
          {display}
          {unit && <span className="ml-1 text-sm font-normal text-fg-subtle">{unit}</span>}
        </button>
      )}
      <div className="mt-1 flex justify-center gap-4">
        <button
          type="button"
          aria-label={`Less ${label.toLowerCase()}`}
          onClick={() => onChange(round(value - step))}
          className={round44}
        >
          <Minus className="size-4.5" />
        </button>
        <button
          type="button"
          aria-label={`More ${label.toLowerCase()}`}
          onClick={() => onChange(round(value + step))}
          className={round44}
        >
          <Plus className="size-4.5" />
        </button>
      </div>
    </div>
  );
}

function EntryMenu({
  entry,
  hasNextEntry,
  notesOpen,
  onToggleNotes,
  handlers,
}: {
  entry: EntryDTO;
  hasNextEntry: boolean;
  notesOpen: boolean;
  onToggleNotes: () => void;
  handlers: FocusHandlers;
}) {
  const [open, setOpen] = useState(false);
  const hasLoggedSets = entry.sets.some((set) => set.completed);
  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-label="Exercise options"
        onClick={() => setOpen((value) => !value)}
        className="flex size-9 items-center justify-center rounded-full bg-surface-2 text-fg-muted hover:text-fg"
      >
        <EllipsisVertical className="size-4" />
      </button>
      <Menu open={open} onClose={() => setOpen(false)}>
        <MenuItem disabled={hasLoggedSets} onSelect={choose(() => handlers.onReplace(entry.id))}>
          Replace exercise
        </MenuItem>
        <MenuItem
          disabled={entry.supersetGroup === null && !hasNextEntry}
          onSelect={choose(() => handlers.onSupersetToggle(entry))}
        >
          {entry.supersetGroup !== null ? "Remove superset" : "Superset with next"}
        </MenuItem>
        <MenuItem onSelect={choose(onToggleNotes)}>{notesOpen ? "Hide note" : "Add note"}</MenuItem>
        <MenuItem danger onSelect={choose(() => handlers.onRemove(entry))}>
          Remove exercise
        </MenuItem>
      </Menu>
    </div>
  );
}

// ── View ──────────────────────────────────────────────────────────────

export function ExerciseFocus({
  entries,
  entry,
  finished,
  editingSetId,
  rest,
  mode,
  handlers,
}: {
  entries: EntryDTO[];
  entry: EntryDTO;
  /** The exercise auto-advance just left — "Dip done · +2 reps". */
  finished: EntryDTO | null;
  editingSetId: string | null;
  rest: RestState | null;
  mode: "active" | "edit";
  handlers: FocusHandlers;
}) {
  const [notesOpenFor, setNotesOpenFor] = useState<Record<string, boolean>>({});
  const notesOpen = notesOpenFor[entry.id] ?? Boolean(entry.notes);

  const index = entries.findIndex((e) => e.id === entry.id);
  const previous = entries[index - 1] ?? null;
  const following = entries[index + 1] ?? null;
  const nextIndex = nextSetIndex(entry);
  const nextSet = nextIndex >= 0 ? entry.sets[nextIndex] : null;
  const done = isEntryDone(entry);
  const change = done ? entryChange(entry) : null;
  const labels = setTypeLabels(entry.sets.map((set) => set.type));
  const last = lastLabel(entry);
  const target = targetLabel(entry);
  const reason = target && !done ? (entry.recommendation?.reason ?? null) : null;
  const action = primaryAction(entries, entry.id);
  const finishedChange = finished ? entryChange(finished) : null;

  function runAction() {
    switch (action.kind) {
      case "log":
        handlers.onLogSet(entry.id, entry.sets[action.setIndex]);
        return;
      case "add-set":
        handlers.onAddSet(entry, "WORKING");
        return;
      case "next":
        handlers.onOpen(action.entryId);
        return;
      case "finish":
        handlers.onFinish();
    }
  }

  const actionLabel =
    action.kind === "log"
      ? action.label
      : action.kind === "add-set"
        ? "Add a set"
        : action.kind === "next"
          ? `Next: ${action.name}`
          : mode === "active"
            ? "Finish workout"
            : "Save changes";
  const ActionIcon =
    action.kind === "log" ? Check : action.kind === "next" ? ChevronRight : action.kind === "finish" ? Flag : Plus;

  return (
    <div className="pb-44 md:pb-36">
      <ProgressStrip entries={entries} currentId={entry.id} onOpen={handlers.onOpen} />

      <AnimatePresence initial={false}>
        {finished && finished.id !== entry.id && (
          <motion.button
            key={finished.id}
            type="button"
            onClick={() => handlers.onOpen(finished.id)}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-3 flex w-full items-center gap-2.5 rounded-card bg-success-soft px-4 py-2.5 text-left"
          >
            <Check className="size-4 shrink-0 text-success" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm">
              {finished.exercise.name} done
              <span className="text-fg-muted tabular-nums"> · {loggedLabel(finished)}</span>
            </span>
            {finishedChange && <ChangeLabel change={finishedChange} />}
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={entry.id}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.16 }}
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[0.8125rem] text-fg-muted">
                Exercise {index + 1} of {entries.length}
                {entry.supersetGroup !== null && <span className="text-accent"> · Superset</span>}
              </p>
              <h2 className="text-[1.375rem] leading-tight font-semibold tracking-tight">
                {entry.exercise.name}
              </h2>
              <p className="mt-0.5 text-[0.9375rem]">
                {nextSet ? (
                  <span
                    className={cn(
                      nextSet.type === "WARMUP"
                        ? "text-warning"
                        : nextSet.type === "DROPSET"
                          ? "text-accent"
                          : "text-fg-muted",
                    )}
                  >
                    {setHeading(entry, nextIndex)}
                  </span>
                ) : done ? (
                  <span className="text-fg-muted">
                    Done
                    {change && entry.lastSession ? (
                      <>
                        {" · "}
                        <ChangeLabel change={change} className="text-[0.9375rem]" /> vs last time
                      </>
                    ) : (
                      " · first time"
                    )}
                  </span>
                ) : (
                  <span className="text-fg-muted">No sets yet</span>
                )}
              </p>
            </div>
            <EntryMenu
              entry={entry}
              hasNextEntry={following !== null}
              notesOpen={notesOpen}
              onToggleNotes={() => setNotesOpenFor((open) => ({ ...open, [entry.id]: !notesOpen }))}
              handlers={handlers}
            />
          </div>

          {nextSet && (
            <div key={nextSet.id} className="mb-4 grid grid-cols-2 gap-3">
              <ValueCard
                label="Weight"
                value={nextSet.weightKg ?? 0}
                display={formatWeight(nextSet.weightKg)}
                unit={nextSet.weightKg ? "kg" : undefined}
                step={2.5}
                min={0}
                onChange={(next) =>
                  handlers.onSetValues(entry.id, nextSet.id, { weightKg: next === 0 ? null : next })
                }
              />
              <ValueCard
                label="Reps"
                value={nextSet.reps}
                display={String(nextSet.reps)}
                step={1}
                min={1}
                onChange={(next) => handlers.onSetValues(entry.id, nextSet.id, { reps: Math.round(next) })}
              />
            </div>
          )}

          {notesOpen && (
            <textarea
              defaultValue={entry.notes ?? ""}
              placeholder="Notes for this exercise"
              rows={2}
              onBlur={(event) => {
                const value = event.target.value.trim();
                handlers.onNotes(entry.id, value === "" ? null : value);
              }}
              className="mb-3 w-full resize-none rounded-card bg-surface px-4 py-3 text-sm outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-accent/40"
            />
          )}

          <ListGroup className="px-1 py-2">
            {(last || target) && (
              <div className="px-3 pt-1 pb-2 text-[0.8125rem]">
                <p className="text-fg-muted tabular-nums">
                  {last && <>Last {last}</>}
                  {last && target && " · "}
                  {target && (
                    <>
                      aim <span className="text-fg">{target}</span>
                    </>
                  )}
                </p>
                {/* Why that aim — only while there's still something to aim for. */}
                {reason && <p className="mt-0.5 text-fg-subtle">{reason}</p>}
              </div>
            )}
            <div className="space-y-0.5">
              {entry.sets.map((set, setIndex) => (
                <SetRow
                  key={set.id}
                  set={set}
                  label={labels[setIndex]}
                  isNext={setIndex === nextIndex}
                  isEditing={editingSetId === set.id}
                  onValues={(values) => handlers.onSetValues(entry.id, set.id, values)}
                  onLog={() => handlers.onLogSet(entry.id, set)}
                  onToggleEdit={() => handlers.onToggleEditSet(set.id)}
                  onDelete={() => handlers.onDeleteSet(entry.id, set.id)}
                  onCycleType={() => handlers.onCycleType(entry.id, set)}
                />
              ))}
            </div>
            <div className="flex gap-2 px-1 pt-2 pb-1">
              {(["WORKING", "WARMUP"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handlers.onAddSet(entry, type)}
                  className="rounded-lg px-2.5 py-1.5 text-[0.8125rem] font-medium text-accent hover:bg-surface-2"
                >
                  {type === "WORKING" ? "+ Set" : "+ Warm-up"}
                </button>
              ))}
            </div>
          </ListGroup>
        </motion.div>
      </AnimatePresence>

      {/* The thumb zone: rest, the one big button, previous / next. */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 bg-bg/90 backdrop-blur-xl md:bottom-0 md:left-60">
        {/* Same width as the page column: max-w-2xl plus the layout's px-5 / md:px-10. */}
        <div className="mx-auto max-w-[calc(42rem+2.5rem)] px-5 pt-2 pb-1 md:max-w-[calc(42rem+5rem)] md:px-10 md:pb-5">
          {mode === "active" && (
            <RestPanel rest={rest} onDismiss={handlers.onRestDismiss} onAdd={handlers.onRestAdd} />
          )}
          <motion.button
            type="button"
            onClick={runAction}
            whileTap={{ scale: 0.98 }}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-card bg-accent-strong px-4 text-base font-semibold text-white tabular-nums active:bg-accent"
          >
            <ActionIcon className="size-5 shrink-0" aria-hidden />
            <span className="truncate">{actionLabel}</span>
          </motion.button>
          <div className="flex justify-between gap-4 pt-1 text-[0.8125rem] text-fg-muted">
            <button
              type="button"
              disabled={!previous}
              onClick={() => previous && handlers.onOpen(previous.id)}
              className="min-w-0 truncate py-2 text-left hover:text-fg disabled:invisible"
            >
              ‹ {previous?.exercise.name}
            </button>
            <button
              type="button"
              disabled={!following}
              onClick={() => following && handlers.onOpen(following.id)}
              className="min-w-0 truncate py-2 text-right hover:text-fg disabled:invisible"
            >
              {following?.exercise.name} ›
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
