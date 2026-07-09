"use client";

// Template editor. Edits apply optimistically to local state; failures show
// a banner and resync from the server. Weights display "Auto" when the
// recommendation engine owns them (targetWeightKg null) — stepping a weight
// down to zero hands it back to the engine.
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  EllipsisVertical,
  Play,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Menu, MenuItem } from "@/components/ui/menu";
import { ExercisePicker } from "@/components/workout/exercise-picker";
import { Stepper } from "@/components/workout/set-row";
import { cn, formatWeight, setTypeLabels } from "@/lib/utils";
import {
  addTemplateExerciseAction,
  addTemplateSetAction,
  deleteTemplateAction,
  duplicateTemplateAction,
  moveTemplateEntryAction,
  moveTemplateSetAction,
  removeTemplateEntryAction,
  removeTemplateSetAction,
  renameTemplateAction,
  setTemplateArchivedAction,
  updateTemplateSetAction,
} from "@/server/actions/templates";
import { startWorkoutAction } from "@/server/actions/workouts";
import type { LibraryExerciseDTO } from "@/types/workout";
import type {
  TemplateDetailDTO,
  TemplateEntryDTO,
  TemplateSetDTO,
} from "@/types/templates";
import type { SetType } from "@prisma/client";

const TYPE_CYCLE: Record<SetType, SetType> = {
  WORKING: "WARMUP",
  WARMUP: "DROPSET",
  DROPSET: "WORKING",
};

function move<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const next = [...items];
  const target = index + direction;
  if (target < 0 || target >= next.length) return items;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function TemplateEditor({
  initial,
  library,
  recentIds,
}: {
  initial: TemplateDetailDTO;
  library: LibraryExerciseDTO[];
  recentIds: string[];
}) {
  const router = useRouter();
  const [template, setTemplate] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerBusy, setPickerBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  function apply(
    update: (current: TemplateDetailDTO) => TemplateDetailDTO,
    action: () => Promise<{ ok: boolean; error?: string }>,
  ) {
    setTemplate(update);
    void action().then((result) => {
      if (!result.ok) {
        setError(result.error ?? "Change didn’t save.");
        router.refresh();
      }
    });
  }

  function updateEntry(entryId: string, fn: (entry: TemplateEntryDTO) => TemplateEntryDTO) {
    return (current: TemplateDetailDTO): TemplateDetailDTO => ({
      ...current,
      entries: current.entries.map((entry) =>
        entry.id === entryId ? fn(entry) : entry,
      ),
    });
  }

  function updateSet(
    entryId: string,
    setId: string,
    values: Partial<TemplateSetDTO>,
  ) {
    apply(
      updateEntry(entryId, (entry) => ({
        ...entry,
        sets: entry.sets.map((set) =>
          set.id === setId ? { ...set, ...values } : set,
        ),
      })),
      () =>
        updateTemplateSetAction({
          setId,
          type: values.type,
          targetReps: values.targetReps,
          targetWeightKg: values.targetWeightKg,
        }),
    );
  }

  async function handlePick(exerciseId: string) {
    setPickerBusy(true);
    const result = await addTemplateExerciseAction({
      templateId: template.id,
      exerciseId,
    });
    setPickerBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setTemplate((current) => ({
      ...current,
      entries: [...current.entries, result.data],
    }));
    setPickerOpen(false);
  }

  async function start() {
    setBusy(true);
    const result = await startWorkoutAction({ source: "template", id: template.id });
    if (!result.ok) {
      setError(result.error);
      setBusy(false);
      return;
    }
    router.push("/workouts/active");
  }

  return (
    <div>
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Link
            href="/templates"
            aria-label="Back to templates"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-surface hover:text-fg"
          >
            <ChevronLeft className="size-5" />
          </Link>
          <input
            defaultValue={template.name}
            aria-label="Template name"
            onBlur={(event) => {
              const name = event.target.value.trim();
              if (!name || name === template.name) return;
              apply(
                (current) => ({ ...current, name }),
                () => renameTemplateAction({ templateId: template.id, name }),
              );
            }}
            className="w-full max-w-xs rounded-md border border-transparent bg-transparent px-2 py-1 text-xl font-semibold tracking-tight outline-none hover:border-border focus:border-accent"
          />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={busy || template.entries.length === 0}
            onClick={() => void start()}
            className="inline-flex h-9 items-center gap-2 rounded-field bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            <Play className="size-3.5" />
            Start
          </button>
          <div className="relative">
            <button
              type="button"
              aria-label="Template options"
              onClick={() => setMenuOpen((open) => !open)}
              className="flex size-9 items-center justify-center rounded-field border border-border text-fg-muted hover:bg-surface-2"
            >
              <EllipsisVertical className="size-4" />
            </button>
            <Menu open={menuOpen} onClose={() => setMenuOpen(false)}>
              <MenuItem
                onSelect={() => {
                  setMenuOpen(false);
                  void duplicateTemplateAction({ templateId: template.id }).then(
                    (result) => {
                      if (result.ok) router.push(`/templates/${result.data.id}`);
                    },
                  );
                }}
              >
                Duplicate
              </MenuItem>
              <MenuItem
                onSelect={() => {
                  setMenuOpen(false);
                  void setTemplateArchivedAction({
                    templateId: template.id,
                    archived: !template.archived,
                  }).then(() => router.push("/templates"));
                }}
              >
                {template.archived ? "Restore" : "Archive"}
              </MenuItem>
              <MenuItem
                danger
                onSelect={() => {
                  setMenuOpen(false);
                  setConfirmDelete(true);
                }}
              >
                Delete
              </MenuItem>
            </Menu>
          </div>
        </div>
      </header>

      {error && (
        <p className="mb-4 rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">
          {error}
        </p>
      )}

      <p className="mb-4 text-xs text-fg-subtle">
        Templates own the structure and rep scheme.{" "}
        <span className="text-accent">Auto</span> weights are chosen by the
        recommendation engine from your history each time you start.
      </p>

      <div className="space-y-3">
        {template.entries.map((entry, entryIndex) => {
          const labels = setTypeLabels(entry.sets.map((set) => set.type));
          return (
            <div
              key={entry.id}
              className="rounded-card border border-border bg-surface px-4 py-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="truncate text-sm font-semibold tracking-tight">
                  {entry.exercise.name}
                </h3>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    aria-label="Move exercise up"
                    disabled={entryIndex === 0}
                    onClick={() =>
                      apply(
                        (current) => ({
                          ...current,
                          entries: move(current.entries, entryIndex, -1),
                        }),
                        () =>
                          moveTemplateEntryAction({ entryId: entry.id, direction: -1 }),
                      )
                    }
                    className="flex size-7 items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 disabled:opacity-30"
                  >
                    <ChevronUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move exercise down"
                    disabled={entryIndex === template.entries.length - 1}
                    onClick={() =>
                      apply(
                        (current) => ({
                          ...current,
                          entries: move(current.entries, entryIndex, 1),
                        }),
                        () =>
                          moveTemplateEntryAction({ entryId: entry.id, direction: 1 }),
                      )
                    }
                    className="flex size-7 items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 disabled:opacity-30"
                  >
                    <ChevronDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove exercise"
                    onClick={() =>
                      apply(
                        (current) => ({
                          ...current,
                          entries: current.entries.filter((e) => e.id !== entry.id),
                        }),
                        () => removeTemplateEntryAction({ entryId: entry.id }),
                      )
                    }
                    className="flex size-7 items-center justify-center rounded-md text-danger/70 hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-2.5 space-y-1">
                {entry.sets.map((set, setIndex) => (
                  <div
                    key={set.id}
                    className="grid grid-cols-[1.5rem_1fr_1fr_5rem] items-center gap-2"
                  >
                    <button
                      type="button"
                      aria-label="Change set type"
                      onClick={() =>
                        updateSet(entry.id, set.id, { type: TYPE_CYCLE[set.type] })
                      }
                      className={cn(
                        "text-xs font-semibold",
                        set.type === "WARMUP"
                          ? "text-warning"
                          : set.type === "DROPSET"
                            ? "text-accent"
                            : "text-fg-muted",
                      )}
                    >
                      {labels[setIndex]}
                    </button>

                    <Stepper
                      value={set.targetReps}
                      step={1}
                      format={String}
                      ariaLabel="target reps"
                      onChange={(next) =>
                        updateSet(entry.id, set.id, {
                          targetReps: Math.max(1, Math.round(next)),
                        })
                      }
                    />

                    {set.targetWeightKg === null ? (
                      <button
                        type="button"
                        title="Weight is chosen by the recommendation engine — tap to set a fixed load"
                        onClick={() =>
                          updateSet(entry.id, set.id, { targetWeightKg: 20 })
                        }
                        className="justify-self-center rounded-md bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent"
                      >
                        Auto
                      </button>
                    ) : (
                      <Stepper
                        value={set.targetWeightKg}
                        unit="kg"
                        step={2.5}
                        format={formatWeight}
                        ariaLabel="target weight"
                        onChange={(next) =>
                          updateSet(entry.id, set.id, {
                            targetWeightKg: next === 0 ? null : next,
                          })
                        }
                      />
                    )}

                    <div className="flex items-center justify-end gap-0.5">
                      <button
                        type="button"
                        aria-label="Move set up"
                        disabled={setIndex === 0}
                        onClick={() =>
                          apply(
                            updateEntry(entry.id, (e) => ({
                              ...e,
                              sets: move(e.sets, setIndex, -1),
                            })),
                            () => moveTemplateSetAction({ setId: set.id, direction: -1 }),
                          )
                        }
                        className="flex size-6 items-center justify-center rounded text-fg-subtle hover:bg-surface-2 disabled:opacity-30"
                      >
                        <ChevronUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Move set down"
                        disabled={setIndex === entry.sets.length - 1}
                        onClick={() =>
                          apply(
                            updateEntry(entry.id, (e) => ({
                              ...e,
                              sets: move(e.sets, setIndex, 1),
                            })),
                            () => moveTemplateSetAction({ setId: set.id, direction: 1 }),
                          )
                        }
                        className="flex size-6 items-center justify-center rounded text-fg-subtle hover:bg-surface-2 disabled:opacity-30"
                      >
                        <ChevronDown className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove set"
                        onClick={() =>
                          apply(
                            updateEntry(entry.id, (e) => ({
                              ...e,
                              sets: e.sets.filter((s) => s.id !== set.id),
                            })),
                            () => removeTemplateSetAction({ setId: set.id }),
                          )
                        }
                        className="flex size-6 items-center justify-center rounded text-danger/60 hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  void addTemplateSetAction({ entryId: entry.id }).then((result) => {
                    if (result.ok) {
                      setTemplate(
                        updateEntry(entry.id, (e) => ({
                          ...e,
                          sets: [...e.sets, result.data],
                        })),
                      );
                    }
                  })
                }
                className="mt-2.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-fg-muted hover:bg-surface-2 hover:text-fg"
              >
                + Set
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setPickerOpen(true)}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-card border border-dashed border-border-strong py-3.5 text-sm font-medium text-fg-muted hover:bg-surface hover:text-fg"
      >
        <Plus className="size-4" />
        Add exercise
      </button>

      <ExercisePicker
        open={pickerOpen}
        title="Add exercise"
        library={library}
        recentIds={recentIds}
        excludeIds={template.entries.map((entry) => entry.exercise.id)}
        busy={pickerBusy}
        error={null}
        onClose={() => setPickerOpen(false)}
        onPick={(exerciseId) => void handlePick(exerciseId)}
        onCreate={() => undefined}
      />

      <ConfirmSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() =>
          void deleteTemplateAction({ templateId: template.id }).then(() =>
            router.push("/templates"),
          )
        }
        destructive
        title="Delete template?"
        confirmLabel="Delete"
        description={`“${template.name}” will be removed. Past workouts are not affected.`}
      />
    </div>
  );
}
