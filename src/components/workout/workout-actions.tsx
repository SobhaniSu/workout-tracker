"use client";

// Detail-page menu: duplicate (first-class), edit, template sync, delete.
import { EllipsisVertical, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Menu, MenuItem } from "@/components/ui/menu";
import { Sheet } from "@/components/ui/sheet";
import {
  saveWorkoutAsTemplateAction,
  updateTemplateFromWorkoutAction,
} from "@/server/actions/templates";
import {
  deleteWorkoutAction,
  startWorkoutAction,
} from "@/server/actions/workouts";

export function WorkoutActions({
  workoutId,
  templates,
}: {
  workoutId: string;
  templates: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [templatePicker, setTemplatePicker] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveAsTemplate() {
    setBusy(true);
    const result = await saveWorkoutAsTemplateAction({ workoutId });
    setBusy(false);
    if (result.ok) router.push(`/templates/${result.data.id}`);
    else {
      setError(result.error);
      setOpen(true);
    }
  }

  async function updateTemplate(templateId: string) {
    setBusy(true);
    const result = await updateTemplateFromWorkoutAction({ templateId, workoutId });
    setBusy(false);
    setTemplatePicker(false);
    if (result.ok) router.push(`/templates/${templateId}`);
    else {
      setError(result.error);
      setOpen(true);
    }
  }

  async function duplicate() {
    setBusy(true);
    setError(null);
    const result = await startWorkoutAction({ source: "workout", id: workoutId });
    if (!result.ok) {
      setError(result.error);
      setBusy(false);
      setOpen(true);
      return;
    }
    router.push("/workouts/active");
  }

  async function remove() {
    setBusy(true);
    const result = await deleteWorkoutAction({ workoutId });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      setConfirmDelete(false);
      setOpen(true);
      return;
    }
    router.push("/workouts");
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Workout options"
        onClick={() => setOpen((value) => !value)}
        className="flex size-9 items-center justify-center rounded-field border border-border text-fg-muted hover:bg-surface-2 hover:text-fg"
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <EllipsisVertical className="size-4" />
        )}
      </button>
      <Menu open={open} onClose={() => setOpen(false)}>
        {error && <p className="px-3 py-2 text-xs text-danger">{error}</p>}
        <MenuItem
          disabled={busy}
          onSelect={() => {
            setOpen(false);
            void duplicate();
          }}
        >
          Repeat this workout
        </MenuItem>
        <MenuItem
          disabled={busy}
          onSelect={() => {
            setOpen(false);
            router.push(`/workouts/${workoutId}/edit`);
          }}
        >
          Edit workout
        </MenuItem>
        <MenuItem
          disabled={busy}
          onSelect={() => {
            setOpen(false);
            void saveAsTemplate();
          }}
        >
          Save as template
        </MenuItem>
        {templates.length > 0 && (
          <MenuItem
            disabled={busy}
            onSelect={() => {
              setOpen(false);
              setTemplatePicker(true);
            }}
          >
            Update a template…
          </MenuItem>
        )}
        <MenuItem
          danger
          disabled={busy}
          onSelect={() => {
            setOpen(false);
            setConfirmDelete(true);
          }}
        >
          Delete workout
        </MenuItem>
      </Menu>

      <Sheet
        open={templatePicker}
        onClose={() => setTemplatePicker(false)}
        title="Update which template?"
      >
        <p className="mb-3 text-sm text-fg-muted">
          The template’s exercises and rep scheme will be replaced with this
          workout’s. Loads stay engine-driven.
        </p>
        {templates.map((template) => (
          <button
            key={template.id}
            type="button"
            disabled={busy}
            onClick={() => void updateTemplate(template.id)}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2 disabled:opacity-50"
          >
            {template.name}
          </button>
        ))}
      </Sheet>

      <ConfirmSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
        busy={busy}
        destructive
        title="Delete workout?"
        confirmLabel="Delete"
        description="This workout leaves your history and personal records are recalculated without it. Deleted workouts are recoverable later."
      />
    </div>
  );
}
