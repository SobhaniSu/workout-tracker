"use client";

import { ChevronDown, EllipsisVertical } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Menu, MenuItem } from "@/components/ui/menu";
import { cn, formatWeight, setTypeLabels } from "@/lib/utils";
import type { EntryDTO, SetDTO } from "@/types/workout";
import { SetRow } from "./set-row";
import type { SetValuePatch } from "./workout-reducer";

function lastSessionSummary(entry: EntryDTO): string | null {
  if (!entry.lastSession) return null;
  const workingSets = entry.lastSession.sets.filter((s) => s.type !== "WARMUP");
  if (workingSets.length === 0) return null;
  const line = workingSets
    .map((s) => `${formatWeight(s.weightKg)}×${s.reps}`)
    .join(" · ");
  const date = new Date(entry.lastSession.date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
  return `Last: ${line} — ${date}`;
}

export function ExerciseCard({
  entry,
  expanded,
  editingSetId,
  hasNextEntry,
  onExpand,
  onSetValues,
  onLogSet,
  onToggleEditSet,
  onDeleteSet,
  onCycleType,
  onAddSet,
  onReplace,
  onSupersetToggle,
  onNotes,
  onRemove,
}: {
  entry: EntryDTO;
  expanded: boolean;
  editingSetId: string | null;
  hasNextEntry: boolean;
  onExpand: () => void;
  onSetValues: (setId: string, values: SetValuePatch) => void;
  onLogSet: (set: SetDTO) => void;
  onToggleEditSet: (setId: string) => void;
  onDeleteSet: (setId: string) => void;
  onCycleType: (set: SetDTO) => void;
  onAddSet: (type: "WORKING" | "WARMUP") => void;
  onReplace: () => void;
  onSupersetToggle: () => void;
  onNotes: (notes: string | null) => void;
  onRemove: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(Boolean(entry.notes));

  const doneCount = entry.sets.filter((set) => set.completed).length;
  const nextSetId = entry.sets.find((set) => !set.completed)?.id ?? null;
  const labels = setTypeLabels(entry.sets.map((set) => set.type));
  const summary = lastSessionSummary(entry);
  const hasLoggedSets = entry.sets.some((set) => set.completed);

  return (
    <div
      id={`entry-${entry.id}`}
      className={cn(
        "scroll-mt-4 rounded-card border border-border bg-surface",
        entry.supersetGroup !== null && "border-l-2 border-l-accent/70",
      )}
    >
      <button
        type="button"
        onClick={onExpand}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold tracking-tight">
            {entry.exercise.name}
          </span>
          {entry.supersetGroup !== null && (
            <Badge variant="accent" className="shrink-0">
              Superset
            </Badge>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2 text-xs text-fg-muted tabular-nums">
          {doneCount}/{entry.sets.length}
          <ChevronDown
            className={cn(
              "size-4 transition-transform",
              expanded && "rotate-180",
            )}
          />
        </span>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", bounce: 0, duration: 0.35 }}
            className="overflow-hidden"
          >
            <div className="px-2 pb-3">
              {(summary || true) && (
                <div className="flex items-start justify-between gap-2 px-2 pb-2">
                  <p className="text-xs text-fg-subtle">
                    {summary ?? "First time — no history yet"}
                  </p>
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      aria-label="Exercise options"
                      onClick={() => setMenuOpen((open) => !open)}
                      className="flex size-7 items-center justify-center rounded-md text-fg-muted hover:bg-surface-2"
                    >
                      <EllipsisVertical className="size-4" />
                    </button>
                    <Menu open={menuOpen} onClose={() => setMenuOpen(false)}>
                      <MenuItem
                        disabled={hasLoggedSets}
                        onSelect={() => {
                          setMenuOpen(false);
                          onReplace();
                        }}
                      >
                        Replace exercise
                      </MenuItem>
                      <MenuItem
                        disabled={entry.supersetGroup === null && !hasNextEntry}
                        onSelect={() => {
                          setMenuOpen(false);
                          onSupersetToggle();
                        }}
                      >
                        {entry.supersetGroup !== null
                          ? "Remove superset"
                          : "Superset with next"}
                      </MenuItem>
                      <MenuItem
                        onSelect={() => {
                          setMenuOpen(false);
                          setNotesOpen((open) => !open);
                        }}
                      >
                        {notesOpen ? "Hide note" : "Add note"}
                      </MenuItem>
                      <MenuItem
                        danger
                        onSelect={() => {
                          setMenuOpen(false);
                          onRemove();
                        }}
                      >
                        Remove exercise
                      </MenuItem>
                    </Menu>
                  </div>
                </div>
              )}

              {entry.recommendation &&
                entry.sets.some((set) => !set.completed) && (
                  <p
                    className="mx-2 mb-2 truncate rounded-lg bg-accent-soft px-2.5 py-1.5 text-xs text-accent"
                    title={entry.recommendation.reason}
                  >
                    <span className="font-semibold tabular-nums">
                      {entry.recommendation.targetWeightKg !== null
                        ? `${formatWeight(entry.recommendation.targetWeightKg)} kg × ${entry.recommendation.targetReps}`
                        : `${entry.recommendation.targetReps} reps`}
                    </span>
                    <span className="opacity-80">
                      {" — "}
                      {entry.recommendation.reason}
                    </span>
                  </p>
                )}

              {notesOpen && (
                <textarea
                  defaultValue={entry.notes ?? ""}
                  placeholder="Notes for this exercise…"
                  rows={2}
                  onBlur={(event) => {
                    const value = event.target.value.trim();
                    onNotes(value === "" ? null : value);
                  }}
                  className="mx-2 mb-2 w-[calc(100%-1rem)] resize-none rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none placeholder:text-fg-subtle focus:border-accent"
                />
              )}

              <div className="space-y-0.5">
                {entry.sets.map((set, index) => (
                  <SetRow
                    key={set.id}
                    set={set}
                    label={labels[index]}
                    isNext={set.id === nextSetId}
                    isEditing={editingSetId === set.id}
                    onValues={(values) => onSetValues(set.id, values)}
                    onLog={() => onLogSet(set)}
                    onToggleEdit={() => onToggleEditSet(set.id)}
                    onDelete={() => onDeleteSet(set.id)}
                    onCycleType={() => onCycleType(set)}
                  />
                ))}
              </div>

              <div className="flex gap-2 px-2 pt-2.5">
                <button
                  type="button"
                  onClick={() => onAddSet("WORKING")}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-fg-muted hover:bg-surface-2 hover:text-fg"
                >
                  + Set
                </button>
                <button
                  type="button"
                  onClick={() => onAddSet("WARMUP")}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-fg-muted hover:bg-surface-2 hover:text-fg"
                >
                  + Warm-up
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
