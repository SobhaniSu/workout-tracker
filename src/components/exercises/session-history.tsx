"use client";

// Complete session history: compact rows, expandable to every set.
import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { formatShortDate } from "@/lib/dates";
import { cn, formatVolumeKg, formatWeight, setTypeLabels } from "@/lib/utils";
import type { SessionPointDTO } from "@/types/analytics";

const INITIAL_COUNT = 8;

function sessionSummary(session: SessionPointDTO): string {
  if (session.topWeightKg !== null) {
    const topSet = session.sets
      .filter((set) => set.type !== "WARMUP" && set.weightKg === session.topWeightKg)
      .reduce<number>((best, set) => Math.max(best, set.reps), 0);
    return `${formatWeight(session.topWeightKg)} kg × ${topSet}`;
  }
  return `${session.topReps} reps`;
}

export function SessionHistory({ sessions }: { sessions: SessionPointDTO[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const newestFirst = [...sessions].reverse();
  const visible = showAll ? newestFirst : newestFirst.slice(0, INITIAL_COUNT);

  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      {visible.map((session, index) => {
        const expanded = expandedId === session.workoutId;
        const labels = setTypeLabels(session.sets.map((set) => set.type));
        return (
          <div
            key={session.workoutId}
            className={cn(index > 0 && "border-t border-border")}
          >
            <button
              type="button"
              onClick={() =>
                setExpandedId(expanded ? null : session.workoutId)
              }
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-surface-2/50"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium">
                  {formatShortDate(session.date)}
                </span>
                <span className="block truncate text-xs text-fg-subtle">
                  {session.workoutName}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-3">
                <span className="text-sm font-medium tabular-nums">
                  {sessionSummary(session)}
                </span>
                <span className="hidden text-xs text-fg-subtle tabular-nums sm:inline">
                  {formatVolumeKg(session.volumeKg)}
                </span>
                <ChevronDown
                  className={cn(
                    "size-4 text-fg-subtle transition-transform",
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
                  transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                  className="overflow-hidden"
                >
                  <div className="border-t border-border/60 bg-surface-2/30 px-4 py-3">
                    <div className="space-y-1">
                      {session.sets.map((set, setIndex) => (
                        <p
                          key={setIndex}
                          className={cn(
                            "flex items-center gap-3 text-sm tabular-nums",
                            set.type === "WARMUP" && "opacity-50",
                          )}
                        >
                          <span className="w-5 text-xs font-semibold text-fg-subtle">
                            {labels[setIndex]}
                          </span>
                          <span className="font-medium">
                            {formatWeight(set.weightKg)}
                            {set.weightKg ? " kg" : ""} × {set.reps}
                          </span>
                          {set.rpe !== null && (
                            <span className="text-xs text-fg-subtle">
                              @{set.rpe}
                            </span>
                          )}
                        </p>
                      ))}
                    </div>
                    <p className="mt-2.5 text-xs text-fg-muted">
                      {session.bestE1rm !== null &&
                        `Est. 1RM ${formatWeight(Math.round(session.bestE1rm * 10) / 10)} kg · `}
                      {formatVolumeKg(session.volumeKg)} ·{" "}
                      <Link
                        href={`/workouts/${session.workoutId}`}
                        className="text-accent hover:text-accent-hover"
                      >
                        View workout
                      </Link>
                    </p>
                    {session.notes && (
                      <p className="mt-1.5 text-xs text-fg-subtle italic">
                        {session.notes}
                      </p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}

      {!showAll && newestFirst.length > INITIAL_COUNT && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="w-full border-t border-border px-4 py-2.5 text-sm font-medium text-accent hover:bg-surface-2/50"
        >
          Show all {newestFirst.length} sessions
        </button>
      )}
    </div>
  );
}
