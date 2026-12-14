"use client";

import { useState } from "react";
import { ListSection } from "@/components/ui/list";
import { updateExerciseNotesAction } from "@/server/actions/workouts";

export function ExerciseNotes({
  exerciseId,
  initialNotes,
}: {
  exerciseId: string;
  initialNotes: string | null;
}) {
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");

  async function save(value: string) {
    const notes = value.trim() === "" ? null : value.trim();
    if (notes === initialNotes) return;
    const result = await updateExerciseNotesAction({ exerciseId, notes });
    setStatus(result.ok ? "saved" : "error");
    if (result.ok) setTimeout(() => setStatus("idle"), 2000);
  }

  return (
    <ListSection
      title="Notes"
      action={
        status === "saved" ? (
          "Saved"
        ) : status === "error" ? (
          <span className="text-danger">Couldn’t save</span>
        ) : null
      }
    >
      <textarea
        defaultValue={initialNotes ?? ""}
        placeholder="Cues, setup, grip width, seat height…"
        aria-label="Exercise notes"
        rows={3}
        onBlur={(event) => void save(event.target.value)}
        className="block w-full resize-none rounded-card bg-surface px-4 py-3 text-base outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-accent/50 md:text-sm"
      />
    </ListSection>
  );
}
