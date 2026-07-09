"use client";

// Search-first picker. The whole library ships with the page (it's tiny), so
// search — including alias matching ("OHP" → Overhead Press) — is client-side
// and instant.
import { Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { MUSCLE_GROUP_LABELS } from "@/lib/constants";
import { searchExercises, type SearchMatch } from "@/lib/exercise-search";
import { cn } from "@/lib/utils";
import type { LibraryExerciseDTO } from "@/types/workout";
import type { MuscleGroup } from "@prisma/client";

type Match = SearchMatch<LibraryExerciseDTO>;

export function ExercisePicker({
  open,
  title,
  library,
  recentIds,
  excludeIds,
  busy,
  error,
  onClose,
  onPick,
  onCreate,
}: {
  open: boolean;
  title: string;
  library: LibraryExerciseDTO[];
  recentIds: string[];
  excludeIds: string[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onPick: (exerciseId: string) => void;
  onCreate: (name: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);

  const muscles = useMemo(() => {
    const present = new Set<MuscleGroup>();
    for (const exercise of library) {
      for (const m of exercise.primaryMuscles) present.add(m);
    }
    return [...present].sort((a, b) =>
      MUSCLE_GROUP_LABELS[a].localeCompare(MUSCLE_GROUP_LABELS[b]),
    );
  }, [library]);

  const available = useMemo(
    () => library.filter((exercise) => !excludeIds.includes(exercise.id)),
    [library, excludeIds],
  );

  const trimmed = query.trim();
  const results = useMemo<Match[]>(() => {
    const base = trimmed
      ? searchExercises(available, trimmed)
      : available.map((exercise) => ({ exercise, rank: 0, viaAlias: null }));
    return muscle
      ? base.filter((match) => match.exercise.primaryMuscles.includes(muscle))
      : base;
  }, [available, trimmed, muscle]);

  const recents = useMemo(() => {
    if (trimmed || muscle) return [];
    return recentIds
      .map((id) => available.find((exercise) => exercise.id === id))
      .filter((exercise): exercise is LibraryExerciseDTO => Boolean(exercise));
  }, [recentIds, available, trimmed, muscle]);

  const exactExists = library.some(
    (exercise) =>
      exercise.name.toLowerCase() === trimmed.toLowerCase() ||
      exercise.aliases.some((a) => a.toLowerCase() === trimmed.toLowerCase()),
  );

  function Row({ exercise, viaAlias }: { exercise: LibraryExerciseDTO; viaAlias?: string | null }) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => onPick(exercise.id)}
        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-surface-2 disabled:opacity-50"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">
            {exercise.name}
          </span>
          {viaAlias && (
            <span className="block text-xs text-fg-subtle">aka {viaAlias}</span>
          )}
        </span>
        <span className="flex shrink-0 gap-1">
          {exercise.primaryMuscles.slice(0, 2).map((m) => (
            <Badge key={m}>{MUSCLE_GROUP_LABELS[m]}</Badge>
          ))}
        </span>
      </button>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title={title} className="h-[85dvh]">
      <div className="relative mb-3">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search exercises…"
          className="w-full rounded-field border border-border bg-bg py-2.5 pr-3 pl-9 text-sm outline-none placeholder:text-fg-subtle focus:border-accent"
        />
      </div>

      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
        {muscles.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMuscle(muscle === m ? null : m)}
            className={cn(
              "shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium",
              muscle === m
                ? "border-accent/50 bg-accent-soft text-accent"
                : "border-border text-fg-muted hover:text-fg",
            )}
          >
            {MUSCLE_GROUP_LABELS[m]}
          </button>
        ))}
      </div>

      {error && (
        <p className="mb-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {recents.length > 0 && (
        <>
          <p className="px-3 pb-1 text-xs font-medium tracking-wide text-fg-subtle uppercase">
            Recent
          </p>
          {recents.map((exercise) => (
            <Row key={`recent-${exercise.id}`} exercise={exercise} />
          ))}
          <p className="px-3 pt-3 pb-1 text-xs font-medium tracking-wide text-fg-subtle uppercase">
            All exercises
          </p>
        </>
      )}

      {results.map(({ exercise, viaAlias }) => (
        <Row key={exercise.id} exercise={exercise} viaAlias={viaAlias} />
      ))}

      {trimmed.length >= 2 && !exactExists && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onCreate(trimmed)}
          className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-accent hover:bg-surface-2 disabled:opacity-50"
        >
          <Plus className="size-4" />
          Create “{trimmed}”
        </button>
      )}

      {results.length === 0 && trimmed.length < 2 && (
        <p className="px-3 py-6 text-center text-sm text-fg-subtle">
          No exercises match.
        </p>
      )}
    </Sheet>
  );
}
