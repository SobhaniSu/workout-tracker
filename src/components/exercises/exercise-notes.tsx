"use client";

import { useState } from "react";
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
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-xs font-medium tracking-wide text-fg-subtle uppercase">
          Notes
        </h2>
        {status === "saved" && (
          <span className="text-xs text-fg-subtle">Saved</span>
        )}
        {status === "error" && (
          <span className="text-xs text-danger">Couldn’t save</span>
        )}
      </div>
      <textarea
        defaultValue={initialNotes ?? ""}
        placeholder="Cues, setup, grip width, seat height…"
        rows={3}
        onBlur={(event) => void save(event.target.value)}
        className="w-full resize-none rounded-card border border-border bg-surface px-4 py-3 text-sm outline-none placeholder:text-fg-subtle focus:border-accent"
      />
    </div>
  );
}
