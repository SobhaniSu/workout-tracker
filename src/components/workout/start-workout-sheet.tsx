"use client";

// Entry point for every way to begin a session: repeat last, template,
// empty, or a recent workout. Duplication is a first-class citizen here.
import { ChevronRight, Loader2, Play, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { formatShortDate } from "@/lib/dates";
import { cn, plural } from "@/lib/utils";
import { startWorkoutAction } from "@/server/actions/workouts";
import type { StartSourcesDTO } from "@/types/workout";

export type StartInput =
  | { source: "empty" }
  | { source: "template"; id: string }
  | { source: "workout"; id: string };

/** Start a session and open the logger; shared by every start button. */
export function useStartWorkout() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(input: StartInput) {
    setBusy(true);
    setError(null);
    const result = await startWorkoutAction(input);
    if (!result.ok) {
      setError(result.error);
      setBusy(false);
      return;
    }
    router.push("/workouts/active");
  }

  return { start, busy, error };
}

export function StartWorkoutLauncher({
  sources,
  variant,
}: {
  sources: StartSourcesDTO;
  /** "icon": a round + button for page headers (quiet-lists design). */
  variant: "hero" | "button" | "icon";
}) {
  const [open, setOpen] = useState(false);
  const { start, busy, error } = useStartWorkout();

  if (sources.active && variant === "icon") {
    return (
      <Link
        href="/workouts/active"
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent-strong px-3.5 text-sm font-medium text-white"
      >
        <Play className="size-3.5 fill-current" aria-hidden />
        Resume
      </Link>
    );
  }

  if (sources.active) {
    return (
      <Link
        href="/workouts/active"
        className={cn(
          variant === "hero"
            ? "flex items-center justify-between rounded-card border border-accent/40 bg-accent-soft px-5 py-4"
            : "inline-flex h-9 items-center gap-2 rounded-field bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover",
        )}
      >
        {variant === "hero" ? (
          <>
            <span>
              <span className="flex items-center gap-2 text-sm font-semibold">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-accent" />
                </span>
                {sources.active.name} — in progress
              </span>
              <span className="mt-0.5 block text-xs text-fg-muted">
                Pick up where you left off
              </span>
            </span>
            <span className="flex items-center gap-1 text-sm font-medium text-accent">
              Resume <ChevronRight className="size-4" />
            </span>
          </>
        ) : (
          <>Resume workout</>
        )}
      </Link>
    );
  }

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Start workout"
          className="flex size-9 items-center justify-center rounded-full bg-accent-strong text-white transition-transform active:scale-95"
        >
          <Plus className="size-5" aria-hidden />
        </button>
      ) : variant === "hero" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center justify-between rounded-card border border-accent/40 bg-accent-soft px-5 py-4 text-left hover:border-accent/70"
        >
          <span>
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Play className="size-4 text-accent" />
              Start workout
            </span>
            <span className="mt-0.5 block text-xs text-fg-muted">
              {sources.lastWorkout
                ? `Repeat ${sources.lastWorkout.name} or start fresh`
                : "Log your first session"}
            </span>
          </span>
          <ChevronRight className="size-4 text-accent" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-9 items-center gap-2 rounded-field bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover"
        >
          <Play className="size-3.5" />
          Start workout
        </button>
      )}

      <StartWorkoutSheet
        open={open}
        onClose={() => setOpen(false)}
        sources={sources}
        start={start}
        busy={busy}
        error={error}
      />
    </>
  );
}

/** Every way to begin: repeat last, template, empty, or a recent workout. */
export function StartWorkoutSheet({
  open,
  onClose,
  sources,
  start,
  busy,
  error,
}: {
  open: boolean;
  onClose: () => void;
  sources: StartSourcesDTO;
  start: (input: StartInput) => Promise<void>;
  busy: boolean;
  error: string | null;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Start workout">
      {error && (
        <p className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {sources.lastWorkout && (
        <>
          <p className="pb-1.5 text-xs font-medium tracking-wide text-fg-subtle uppercase">
            Repeat last
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void start({ source: "workout", id: sources.lastWorkout!.id })}
            className="mb-4 flex w-full items-center justify-between gap-3 rounded-card border border-border bg-surface-2/50 px-4 py-3.5 text-left hover:border-border-strong disabled:opacity-60"
          >
            <span className="min-w-0">
              <span className="block text-sm font-semibold">
                {sources.lastWorkout.name}
                <span className="ml-2 text-xs font-normal text-fg-subtle">
                  {formatShortDate(sources.lastWorkout.date)}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-xs text-fg-muted">
                {sources.lastWorkout.exerciseNames.slice(0, 3).join(", ")}
                {sources.lastWorkout.exerciseNames.length > 3 &&
                  ` +${sources.lastWorkout.exerciseNames.length - 3}`}{" "}
                · {sources.lastWorkout.setCount} sets
              </span>
            </span>
            {busy ? (
              <Loader2 className="size-4 shrink-0 animate-spin text-accent" />
            ) : (
              <Play className="size-4 shrink-0 text-accent" />
            )}
          </button>
        </>
      )}

      {sources.templates.length > 0 && (
        <>
          <p className="pb-1.5 text-xs font-medium tracking-wide text-fg-subtle uppercase">
            From template
          </p>
          <div className="mb-4 grid grid-cols-3 gap-2">
            {sources.templates.map((template) => (
              <button
                key={template.id}
                type="button"
                disabled={busy}
                onClick={() => void start({ source: "template", id: template.id })}
                className="rounded-xl border border-border px-3 py-3 text-left hover:border-border-strong disabled:opacity-60"
              >
                <span className="block truncate text-sm font-medium">
                  {template.name}
                </span>
                <span className="text-xs text-fg-subtle">
                  {template.exerciseCount} exercises
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      <button
        type="button"
        disabled={busy}
        onClick={() => void start({ source: "empty" })}
        className="flex w-full items-center gap-2 rounded-card border border-dashed border-border-strong px-4 py-3 text-sm font-medium text-fg-muted hover:bg-surface-2 hover:text-fg disabled:opacity-60"
      >
        <Plus className="size-4" />
        Empty workout
      </button>

      {sources.recents.length > 0 && (
        <>
          <p className="pt-4 pb-1.5 text-xs font-medium tracking-wide text-fg-subtle uppercase">
            Recent — tap to repeat
          </p>
          {sources.recents.map((recent) => (
            <button
              key={recent.id}
              type="button"
              disabled={busy}
              onClick={() => void start({ source: "workout", id: recent.id })}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left hover:bg-surface-2 disabled:opacity-60"
            >
              <span className="text-sm font-medium">{recent.name}</span>
              <span className="text-xs text-fg-subtle">
                {formatShortDate(recent.date)} · {plural(recent.exerciseNames.length, "exercise")}
              </span>
            </button>
          ))}
        </>
      )}
    </Sheet>
  );
}
