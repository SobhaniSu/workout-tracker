"use client";

import { ChevronRight, Loader2, Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StartWorkoutSheet, useStartWorkout } from "@/components/workout/start-workout-sheet";
import type { NextUpDTO, StartSourcesDTO } from "@/types/workout";

// The Today screen's one hero action. One tap starts the split that's due
// (repeating its last session, with the engine's targets); "Other workout"
// opens the full start sheet. An open session turns it into Resume.

const HERO =
  "flex w-full items-center gap-4 rounded-card bg-accent-strong px-5 py-4 text-left text-white transition-transform active:scale-[0.99]";

function HeroText({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-[0.8125rem] text-on-accent-muted">{eyebrow}</span>
      <span className="block truncate text-xl leading-tight font-semibold tracking-tight">{title}</span>
      <span className="mt-0.5 block truncate text-[0.8125rem] text-on-accent-muted">{detail}</span>
    </span>
  );
}

export function NextUpCard({
  nextUp,
  lastLabel,
  sources,
}: {
  nextUp: NextUpDTO | null;
  /** e.g. "Last Thu 10 Dec · 96 min", formatted on the server in the user's zone. */
  lastLabel: string | null;
  sources: StartSourcesDTO;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const { start, busy, error } = useStartWorkout();

  if (sources.active) {
    return (
      <div className="mb-7">
        <Link href="/workouts/active" className={HERO}>
          <HeroText eyebrow="In progress" title={`Resume ${sources.active.name}`} detail="Pick up where you left off" />
          <ChevronRight className="size-5 shrink-0" aria-hidden />
        </Link>
      </div>
    );
  }

  return (
    <div className="mb-7">
      {nextUp ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void start({ source: "workout", id: nextUp.workoutId })}
          className={HERO}
        >
          <HeroText eyebrow="Next up" title={`Start ${nextUp.name}`} detail={lastLabel ?? ""} />
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-accent-strong">
            {busy ? (
              <Loader2 className="size-5 animate-spin" aria-hidden />
            ) : (
              <Play className="size-5 translate-x-px fill-current" aria-hidden />
            )}
          </span>
        </button>
      ) : (
        <button type="button" onClick={() => setSheetOpen(true)} className={HERO}>
          <HeroText
            eyebrow="Ready when you are"
            title="Start workout"
            detail={sources.lastWorkout ? `Repeat ${sources.lastWorkout.name} or start fresh` : "Log your first session"}
          />
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-accent-strong">
            <Play className="size-5 translate-x-px fill-current" aria-hidden />
          </span>
        </button>
      )}

      {error && !sheetOpen && (
        <p className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>
      )}

      {nextUp && (
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="mx-auto mt-2 block rounded-lg px-3 py-1.5 text-[0.8125rem] font-medium text-accent hover:text-accent-hover"
        >
          Other workout
        </button>
      )}

      <StartWorkoutSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        sources={sources}
        start={start}
        busy={busy}
        error={error}
      />
    </div>
  );
}
