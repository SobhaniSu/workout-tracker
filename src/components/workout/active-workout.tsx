"use client";

// The logging screen. All state changes are optimistic (reducer); every
// change is persisted through the serialized mutation queue so order is
// preserved and nothing races or silently fails.
import {
  Check,
  ChevronLeft,
  CloudAlert,
  EllipsisVertical,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useReducer, useRef, useState } from "react";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Menu, MenuItem } from "@/components/ui/menu";
import { DEFAULT_REPS } from "@/lib/prefill-core";
import { resolveRestSeconds } from "@/lib/rest-config";
import {
  clearSessionSnapshot,
  saveSessionSnapshot,
} from "@/lib/session-snapshot";
import { formatClock } from "@/lib/utils";
import {
  addExerciseAction,
  addSetAction,
  clearSupersetAction,
  createExerciseAction,
  deleteSetAction,
  discardWorkoutAction,
  logSetAction,
  removeExerciseAction,
  renameWorkoutAction,
  replaceExerciseAction,
  supersetWithNextAction,
  updateEntryNotesAction,
  updateSetAction,
} from "@/server/actions/workouts";
import type {
  ActiveWorkoutDTO,
  EntryDTO,
  LibraryExerciseDTO,
  SetDTO,
} from "@/types/workout";
import type { SetType } from "@prisma/client";
import { ExerciseCard } from "./exercise-card";
import { ExercisePicker } from "./exercise-picker";
import { FinishFlow } from "./finish-flow";
import { RestTimer } from "./rest-timer";
import { useMutationQueue } from "./use-mutation-queue";
import {
  initWorkoutState,
  workoutReducer,
  type SetValuePatch,
} from "./workout-reducer";

const TYPE_CYCLE: Record<SetType, SetType> = {
  WORKING: "WARMUP",
  WARMUP: "DROPSET",
  DROPSET: "WORKING",
};

function ElapsedTimer({ startedAt }: { startedAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const seconds = (now - new Date(startedAt).getTime()) / 1000;
  return (
    <span className="text-xs text-fg-muted tabular-nums">
      {formatClock(seconds)}
    </span>
  );
}

type PickerState = null | { mode: "add" } | { mode: "replace"; entryId: string };
type ConfirmState =
  | null
  | { kind: "discard" }
  | { kind: "remove-entry"; entry: EntryDTO };

export function ActiveWorkout({
  initial,
  library: initialLibrary,
  recentIds,
  mode,
}: {
  initial: ActiveWorkoutDTO;
  library: LibraryExerciseDTO[];
  recentIds: string[];
  mode: "active" | "edit";
}) {
  const router = useRouter();
  const [state, dispatch] = useReducer(workoutReducer, initial, initWorkoutState);
  const queue = useMutationQueue();
  const [library, setLibrary] = useState(initialLibrary);
  const [picker, setPicker] = useState<PickerState>(null);
  const [pickerBusy, setPickerBusy] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [headerMenu, setHeaderMenu] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const workout = state.workout;

  // Offline resilience: mirror the session locally on every change so the
  // offline fallback can show it and nothing feels lost on flaky WiFi.
  useEffect(() => {
    if (mode !== "active") return;
    saveSessionSnapshot(workout);
  }, [workout, mode]);

  // Auto-advance can expand a card below the fold — keep it in view.
  const initialRender = useRef(true);
  useEffect(() => {
    if (initialRender.current) {
      initialRender.current = false;
      return;
    }
    if (!state.expandedEntryId) return;
    const timeout = setTimeout(() => {
      document
        .getElementById(`entry-${state.expandedEntryId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 300); // wait for the collapse/expand spring to settle
    return () => clearTimeout(timeout);
  }, [state.expandedEntryId]);

  // ── Set handlers ────────────────────────────────────────────────────

  function handleSetValues(entryId: string, setId: string, values: SetValuePatch) {
    dispatch({ type: "set-values", entryId, setId, values });
    queue.enqueue({
      key: `set:${setId}`,
      run: (mapId) => updateSetAction({ setId: mapId(setId), ...values }),
    });
  }

  function handleLogSet(entryId: string, set: SetDTO) {
    const restSeconds = mode === "active" ? resolveRestSeconds(set.type) : null;
    dispatch({ type: "log-set", entryId, setId: set.id, restSeconds });
    queue.enqueue({
      run: (mapId) =>
        logSetAction({
          setId: mapId(set.id),
          weightKg: set.weightKg,
          reps: set.reps,
        }),
    });

    // First-time exercises have no history to prefill from, so the logged
    // values become the plan: later sets the user hasn't touched inherit them.
    const entry = workout.entries.find((e) => e.id === entryId);
    if (entry && !entry.lastSession && set.type !== "WARMUP") {
      const index = entry.sets.findIndex((s) => s.id === set.id);
      const targets = entry.sets
        .slice(index + 1)
        .filter(
          (s) =>
            !s.completed &&
            s.type !== "WARMUP" &&
            !state.touchedSetIds.has(s.id),
        );
      if (targets.length > 0) {
        const values = { weightKg: set.weightKg, reps: set.reps };
        dispatch({
          type: "propagate-values",
          entryId,
          setIds: targets.map((t) => t.id),
          values,
        });
        for (const target of targets) {
          queue.enqueue({
            key: `set:${target.id}`,
            run: (mapId) => updateSetAction({ setId: mapId(target.id), ...values }),
          });
        }
      }
    }
  }

  function handleAddSet(entry: EntryDTO, type: "WORKING" | "WARMUP") {
    const lastOfKind = [...entry.sets]
      .reverse()
      .find((s) => (type === "WARMUP" ? s.type === "WARMUP" : s.type !== "WARMUP"));
    const fromLastSession = entry.lastSession?.sets[entry.sets.length];
    const source =
      type === "WARMUP"
        ? (lastOfKind ?? { weightKg: null, reps: 10 })
        : (fromLastSession ?? lastOfKind ?? { weightKg: null, reps: DEFAULT_REPS });

    const tempId = `tmp-${crypto.randomUUID()}`;
    const set: SetDTO = {
      id: tempId,
      order: entry.sets.length,
      type,
      weightKg: source.weightKg,
      reps: source.reps,
      rpe: null,
      notes: null,
      completed: false,
    };
    dispatch({ type: "add-set", entryId: entry.id, set });
    queue.enqueue({
      run: (mapId) =>
        addSetAction({
          entryId: mapId(entry.id),
          type,
          weightKg: source.weightKg,
          reps: source.reps,
        }),
      onSuccess: (data) => {
        const created = data as SetDTO;
        queue.registerId(tempId, created.id);
        dispatch({
          type: "reconcile-set",
          entryId: entry.id,
          tempId,
          realId: created.id,
        });
      },
    });
  }

  function handleDeleteSet(entryId: string, setId: string) {
    dispatch({ type: "delete-set", entryId, setId });
    dispatch({ type: "edit-set", setId: null });
    queue.enqueue({
      run: (mapId) => deleteSetAction({ setId: mapId(setId) }),
    });
  }

  function handleCycleType(entryId: string, set: SetDTO) {
    if (set.completed) return;
    handleSetValues(entryId, set.id, { type: TYPE_CYCLE[set.type] });
  }

  // ── Entry handlers ──────────────────────────────────────────────────

  async function handlePick(exerciseId: string) {
    if (!picker) return;
    setPickerBusy(true);
    setPickerError(null);
    try {
      if (picker.mode === "add") {
        const result = await addExerciseAction({
          workoutId: workout.id,
          exerciseId,
        });
        if (!result.ok) throw new Error(result.error);
        dispatch({ type: "add-entry", entry: result.data });
      } else {
        const result = await replaceExerciseAction({
          entryId: picker.entryId,
          exerciseId,
        });
        if (!result.ok) throw new Error(result.error);
        dispatch({
          type: "replace-entry",
          entryId: picker.entryId,
          entry: result.data,
        });
      }
      setPicker(null);
    } catch (error) {
      setPickerError(error instanceof Error ? error.message : "Failed to add.");
    } finally {
      setPickerBusy(false);
    }
  }

  async function handleCreateExercise(name: string) {
    setPickerBusy(true);
    setPickerError(null);
    try {
      const result = await createExerciseAction({ name });
      if (!result.ok) throw new Error(result.error);
      setLibrary((current) =>
        [...current, result.data].sort((a, b) => a.name.localeCompare(b.name)),
      );
      await handlePick(result.data.id);
    } catch (error) {
      setPickerError(
        error instanceof Error ? error.message : "Failed to create exercise.",
      );
      setPickerBusy(false);
    }
  }

  function handleRemoveEntry(entry: EntryDTO) {
    // Removing logged work is destructive — confirm; planned-only entries go
    // straight away.
    if (entry.sets.some((set) => set.completed)) {
      setConfirm({ kind: "remove-entry", entry });
      return;
    }
    removeEntryNow(entry);
  }

  function removeEntryNow(entry: EntryDTO) {
    dispatch({ type: "remove-entry", entryId: entry.id });
    queue.enqueue({
      run: () => removeExerciseAction({ entryId: entry.id }),
    });
  }

  function handleSupersetToggle(entry: EntryDTO) {
    if (entry.supersetGroup !== null) {
      const members = workout.entries.filter(
        (e) => e.supersetGroup === entry.supersetGroup,
      );
      const cleared =
        members.length <= 2 ? members.map((e) => e.id) : [entry.id];
      dispatch({ type: "superset", entryIds: cleared, group: null });
      queue.enqueue({
        run: () => clearSupersetAction({ entryId: entry.id }),
      });
      return;
    }
    const index = workout.entries.findIndex((e) => e.id === entry.id);
    const next = workout.entries[index + 1];
    if (!next) return;
    const group =
      workout.entries.reduce((max, e) => Math.max(max, e.supersetGroup ?? 0), 0) + 1;
    dispatch({ type: "superset", entryIds: [entry.id, next.id], group });
    queue.enqueue({
      run: () => supersetWithNextAction({ entryId: entry.id }),
    });
  }

  function handleEntryNotes(entryId: string, notes: string | null) {
    dispatch({ type: "entry-notes", entryId, notes });
    queue.enqueue({
      key: `entry-notes:${entryId}`,
      run: () => updateEntryNotesAction({ entryId, notes }),
    });
  }

  // ── Workout handlers ────────────────────────────────────────────────

  function handleRename(name: string) {
    const trimmed = name.trim();
    setRenaming(false);
    if (!trimmed || trimmed === workout.name) return;
    dispatch({ type: "rename", name: trimmed });
    queue.enqueue({
      key: "rename",
      run: () => renameWorkoutAction({ workoutId: workout.id, name: trimmed }),
    });
  }

  async function handleDiscard() {
    setConfirmBusy(true);
    try {
      await queue.drain();
    } catch {
      // fall through — discarding is still what the user wants
    }
    const result = await discardWorkoutAction({ workoutId: workout.id });
    setConfirmBusy(false);
    if (result.ok) {
      clearSessionSnapshot();
      router.push("/");
    }
  }

  // ── Derived ─────────────────────────────────────────────────────────

  const loggedSets = workout.entries.reduce(
    (sum, entry) => sum + entry.sets.filter((set) => set.completed).length,
    0,
  );
  const plannedLeft = workout.entries.reduce(
    (sum, entry) => sum + entry.sets.filter((set) => !set.completed).length,
    0,
  );
  const volumeKg = workout.entries.reduce(
    (sum, entry) =>
      sum +
      entry.sets
        .filter((set) => set.completed && set.type !== "WARMUP")
        .reduce((v, set) => v + (set.weightKg ?? 0) * set.reps, 0),
    0,
  );

  return (
    <div className="pb-16">
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href={mode === "active" ? "/" : `/workouts/${workout.id}`}
            aria-label="Back"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-surface hover:text-fg"
          >
            <ChevronLeft className="size-5" />
          </Link>
          <div className="min-w-0">
            {renaming ? (
              <input
                autoFocus
                defaultValue={workout.name}
                onBlur={(event) => handleRename(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    handleRename((event.target as HTMLInputElement).value);
                  }
                }}
                className="w-40 rounded-md border border-accent bg-bg px-2 py-0.5 text-base font-semibold tracking-tight outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => setRenaming(true)}
                className="block max-w-48 truncate text-left text-base font-semibold tracking-tight md:max-w-xs"
              >
                {workout.name}
              </button>
            )}
            <div className="flex items-center gap-2">
              {mode === "active" ? (
                <ElapsedTimer startedAt={workout.startedAt} />
              ) : (
                <span className="text-xs text-fg-muted">Editing</span>
              )}
              <span className="text-xs text-fg-subtle tabular-nums">
                · {loggedSets} sets
              </span>
              {queue.status === "syncing" && (
                <span className="text-xs text-fg-subtle">Saving…</span>
              )}
              {queue.status === "retrying" && (
                <span className="text-xs text-warning">
                  Offline — will sync
                </span>
              )}
              {queue.status === "idle" && (
                <Check className="size-3 text-fg-subtle" aria-label="Saved" />
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFinishOpen(true)}
            className="rounded-field bg-accent px-3.5 py-1.5 text-sm font-medium text-white hover:bg-accent-hover"
          >
            {mode === "active" ? "Finish" : "Save"}
          </button>
          {mode === "active" && (
            <div className="relative">
              <button
                type="button"
                aria-label="Workout options"
                onClick={() => setHeaderMenu((open) => !open)}
                className="flex size-8 items-center justify-center rounded-lg text-fg-muted hover:bg-surface hover:text-fg"
              >
                <EllipsisVertical className="size-4" />
              </button>
              <Menu open={headerMenu} onClose={() => setHeaderMenu(false)}>
                <MenuItem
                  danger
                  onSelect={() => {
                    setHeaderMenu(false);
                    setConfirm({ kind: "discard" });
                  }}
                >
                  Discard workout
                </MenuItem>
              </Menu>
            </div>
          )}
        </div>
      </header>

      {queue.status === "error" && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-danger/30 bg-danger-soft px-4 py-2.5">
          <p className="flex items-center gap-2 text-sm text-danger">
            <CloudAlert className="size-4" />
            Some changes didn’t save.
          </p>
          <button
            type="button"
            onClick={queue.retry}
            className="rounded-md bg-danger/15 px-3 py-1 text-sm font-medium text-danger hover:bg-danger/25"
          >
            Retry
          </button>
        </div>
      )}

      <div className="space-y-3">
        {workout.entries.map((entry, index) => (
          <ExerciseCard
            key={entry.id}
            entry={entry}
            expanded={state.expandedEntryId === entry.id}
            editingSetId={state.editingSetId}
            hasNextEntry={index < workout.entries.length - 1}
            onExpand={() =>
              dispatch({
                type: "expand-entry",
                entryId: state.expandedEntryId === entry.id ? null : entry.id,
              })
            }
            onSetValues={(setId, values) =>
              handleSetValues(entry.id, setId, values)
            }
            onLogSet={(set) => handleLogSet(entry.id, set)}
            onToggleEditSet={(setId) =>
              dispatch({
                type: "edit-set",
                setId: state.editingSetId === setId ? null : setId,
              })
            }
            onDeleteSet={(setId) => handleDeleteSet(entry.id, setId)}
            onCycleType={(set) => handleCycleType(entry.id, set)}
            onAddSet={(type) => handleAddSet(entry, type)}
            onReplace={() => setPicker({ mode: "replace", entryId: entry.id })}
            onSupersetToggle={() => handleSupersetToggle(entry)}
            onNotes={(notes) => handleEntryNotes(entry.id, notes)}
            onRemove={() => handleRemoveEntry(entry)}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={() => setPicker({ mode: "add" })}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-card border border-dashed border-border-strong py-3.5 text-sm font-medium text-fg-muted hover:bg-surface hover:text-fg"
      >
        <Plus className="size-4" />
        Add exercise
      </button>

      <ExercisePicker
        open={picker !== null}
        title={picker?.mode === "replace" ? "Replace exercise" : "Add exercise"}
        library={library}
        recentIds={recentIds}
        excludeIds={workout.entries.map((entry) => entry.exercise.id)}
        busy={pickerBusy}
        error={pickerError}
        onClose={() => {
          setPicker(null);
          setPickerError(null);
        }}
        onPick={(exerciseId) => void handlePick(exerciseId)}
        onCreate={(name) => void handleCreateExercise(name)}
      />

      {mode === "active" && (
        <RestTimer
          rest={state.rest}
          onDismiss={() => dispatch({ type: "rest-dismiss" })}
          onAdd={(seconds) => dispatch({ type: "rest-add", seconds })}
        />
      )}

      <ConfirmSheet
        open={confirm?.kind === "discard"}
        onClose={() => setConfirm(null)}
        onConfirm={() => void handleDiscard()}
        busy={confirmBusy}
        destructive
        title="Discard workout?"
        confirmLabel="Discard"
        description="This session and its logged sets leave your history. Discarded workouts are recoverable later."
      />
      <ConfirmSheet
        open={confirm?.kind === "remove-entry"}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm?.kind === "remove-entry") removeEntryNow(confirm.entry);
          setConfirm(null);
        }}
        destructive
        title="Remove exercise?"
        confirmLabel="Remove"
        description={
          confirm?.kind === "remove-entry"
            ? `${confirm.entry.exercise.name} has logged sets — removing it deletes them from this workout.`
            : ""
        }
      />

      <FinishFlow
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
        mode={mode}
        workoutId={workout.id}
        workoutName={workout.name}
        stats={{
          exerciseCount: workout.entries.filter((entry) =>
            entry.sets.some((set) => set.completed),
          ).length,
          loggedSets,
          plannedLeft,
          volumeKg,
        }}
        drain={queue.drain}
        onRename={handleRename}
      />
    </div>
  );
}
