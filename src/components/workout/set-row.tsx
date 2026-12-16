"use client";

// One set row. Three visual states: logged (solid, tappable to edit),
// up-next (highlighted, prominent check), planned (ghost values). The next
// set's values are adjusted in the focus view's big cards; a row shows its
// own steppers only when tapped to edit. Logging stays one tap.
import { Check, Minus, Plus, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { QUICK } from "@/lib/motion";
import { cn, formatWeight } from "@/lib/utils";
import type { SetDTO } from "@/types/workout";
import type { SetValuePatch } from "./workout-reducer";

const RPE_OPTIONS = [7, 7.5, 8, 8.5, 9, 9.5, 10];

export function Stepper({
  value,
  unit,
  onChange,
  step,
  format,
  ariaLabel,
}: {
  value: number;
  unit?: string;
  onChange: (next: number) => void;
  step: number;
  format: (value: number) => string;
  ariaLabel: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  function commitDraft() {
    setEditing(false);
    const parsed = Number(draft.replace(",", "."));
    if (!Number.isNaN(parsed) && parsed >= 0) onChange(parsed);
  }

  return (
    <span className="flex items-center justify-center gap-1 select-none">
      <button
        type="button"
        aria-label={`Decrease ${ariaLabel}`}
        onClick={() => onChange(Math.max(0, Math.round((value - step) * 100) / 100))}
        className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border text-fg-muted active:bg-surface-2"
      >
        <Minus className="size-3.5" />
      </button>
      {editing ? (
        <input
          autoFocus
          inputMode="decimal"
          defaultValue={value === 0 ? "" : String(value)}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commitDraft}
          onKeyDown={(event) => {
            if (event.key === "Enter") commitDraft();
          }}
          className="w-16 rounded-md border border-fg-muted bg-bg px-1 py-0.5 text-center font-medium tabular-nums outline-none md:text-sm"
        />
      ) : (
        <button
          type="button"
          aria-label={`Enter ${ariaLabel}`}
          onClick={() => {
            setDraft(String(value));
            setEditing(true);
          }}
          className="min-w-11 rounded-md px-1 py-0.5 text-center text-[0.9375rem] font-medium tabular-nums"
        >
          {format(value)}
          {unit && value !== 0 && (
            <span className="ml-0.5 text-xs text-fg-muted">{unit}</span>
          )}
        </button>
      )}
      <button
        type="button"
        aria-label={`Increase ${ariaLabel}`}
        onClick={() => onChange(Math.round((value + step) * 100) / 100)}
        className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border text-fg-muted active:bg-surface-2"
      >
        <Plus className="size-3.5" />
      </button>
    </span>
  );
}

export function SetRow({
  set,
  label,
  isNext,
  isEditing,
  onValues,
  onLog,
  onToggleEdit,
  onDelete,
  onCycleType,
}: {
  set: SetDTO;
  label: string;
  isNext: boolean;
  isEditing: boolean;
  onValues: (values: SetValuePatch) => void;
  onLog: () => void;
  onToggleEdit: () => void;
  onDelete: () => void;
  onCycleType: () => void;
}) {
  const weightValue = set.weightKg ?? 0;
  const showSteppers = isEditing;
  // The check animates in only when a set is logged while this row is on
  // screen — never when the row remounts (switching exercises, resuming).
  const [completedAtMount] = useState(set.completed);
  // Sets still to come and logged warm-ups recede — with solid inks, not
  // row opacity, so every label keeps its contrast on tufa.
  const recede = set.completed ? set.type === "WARMUP" : !isNext;

  return (
    <div>
      <div
        className={cn(
          "grid items-center rounded-lg py-1.5",
          // Two steppers need the room: a tighter grid while editing keeps
          // the row inside a 375 px phone.
          isEditing
            ? "grid-cols-[1.25rem_1fr_1fr_2.75rem] gap-1.5 px-1.5"
            : "grid-cols-[1.75rem_1fr_1fr_3.25rem] gap-2 px-2",
          isNext && !set.completed && "bg-surface-2/60",
        )}
      >
        <button
          type="button"
          aria-label="Change set type"
          onClick={onCycleType}
          disabled={set.completed}
          // W / D carry the type; colour stays neutral so bronze keeps meaning.
          className="text-xs font-semibold text-fg-muted"
        >
          {label}
        </button>

        {showSteppers ? (
          <Stepper
            value={weightValue}
            unit="kg"
            step={2.5}
            format={formatWeight}
            ariaLabel="weight"
            onChange={(next) => onValues({ weightKg: next === 0 ? null : next })}
          />
        ) : (
          <button
            type="button"
            onClick={onToggleEdit}
            className={cn(
              "text-center text-[0.9375rem] font-medium tabular-nums",
              recede && "text-fg-muted",
            )}
          >
            {formatWeight(set.weightKg)}
            <span className={cn("ml-0.5 text-xs", recede ? "text-fg-subtle" : "text-fg-muted")}>
              {set.weightKg ? "kg" : ""}
            </span>
          </button>
        )}

        {showSteppers ? (
          <Stepper
            value={set.reps}
            step={1}
            format={String}
            ariaLabel="reps"
            onChange={(next) => onValues({ reps: Math.round(next) })}
          />
        ) : (
          <button
            type="button"
            onClick={onToggleEdit}
            className={cn(
              "text-center text-[0.9375rem] font-medium tabular-nums",
              recede && "text-fg-muted",
            )}
          >
            {set.reps}
            {set.rpe !== null && (
              <span className={cn("ml-1 text-xs", recede ? "text-fg-subtle" : "text-fg-muted")}>
                @{set.rpe}
              </span>
            )}
          </button>
        )}

        {/* Both branches are the same motion.button, so React keeps the DOM
            node (and keyboard focus) when a set is logged. Only the icon
            remounts. Its own AnimatePresence matters: exercise-focus wraps
            the rows in AnimatePresence initial={false}, which Motion hands
            down to everything mounted inside it, later mounts included —
            that would swallow this `initial`. */}
        {set.completed ? (
          <motion.button
            type="button"
            aria-label="Edit logged set"
            onClick={onToggleEdit}
            className="flex h-10 items-center justify-center rounded-lg bg-success-soft text-success"
          >
            <AnimatePresence>
              <motion.span
                className="flex"
                initial={completedAtMount ? false : { opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={QUICK}
              >
                <Check className="size-4.5" />
              </motion.span>
            </AnimatePresence>
          </motion.button>
        ) : (
          <motion.button
            type="button"
            aria-label="Log set"
            onClick={onLog}
            whileTap={{ scale: 0.88 }}
            className={cn(
              "flex h-10 items-center justify-center rounded-lg border",
              isNext ? "border-fg-subtle text-fg" : "border-border text-fg-subtle",
            )}
          >
            <Check className="size-4.5" />
          </motion.button>
        )}
      </div>

      {isEditing && (
        <div className="mx-2 mb-1 flex items-center justify-between gap-2 rounded-lg bg-surface-2/60 px-2.5 py-2">
          {set.completed ? (
            <div className="flex items-center gap-1">
              <span className="mr-1 text-xs text-fg-muted">RPE</span>
              {RPE_OPTIONS.map((rpe) => (
                <button
                  key={rpe}
                  type="button"
                  onClick={() => onValues({ rpe: set.rpe === rpe ? null : rpe })}
                  className={cn(
                    "rounded-md px-1.5 py-1 text-xs font-medium tabular-nums",
                    set.rpe === rpe ? "bg-fg text-bg" : "text-fg-muted hover:bg-surface-2",
                  )}
                >
                  {rpe}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-xs text-fg-muted">Planned set</span>
          )}
          <button
            type="button"
            aria-label="Delete set"
            onClick={onDelete}
            className="flex size-8 items-center justify-center rounded-md text-danger hover:bg-danger-soft"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
