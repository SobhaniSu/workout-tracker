"use client";

// Ambient rest timer: appears after logging a set, counts down, never blocks.
// Duration comes from lib/rest-config so future settings slot in unchanged.
// Two presentations of one countdown: a floating pill (list view) and a
// panel above the big button (focus view).
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { cn, formatClock } from "@/lib/utils";
import type { RestState } from "./workout-reducer";

type RestProps = {
  rest: RestState | null;
  onDismiss: () => void;
  onAdd: (seconds: number) => void;
};

function useRestCountdown(rest: RestState | null, onDismiss: () => void) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!rest) return;
    const interval = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(interval);
  }, [rest]);

  const remaining = rest ? rest.seconds - (now - rest.startedAt) / 1000 : 0;

  useEffect(() => {
    if (rest && remaining <= 0) onDismiss();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- remaining derives from `now`
  }, [rest, remaining <= 0]);

  return {
    visible: Boolean(rest) && remaining > 0,
    remaining,
    progress: rest ? Math.max(0, remaining / rest.seconds) : 0,
  };
}

function RestControls({ onAdd, onDismiss, strong }: Omit<RestProps, "rest"> & { strong?: boolean }) {
  const button = "rounded-md px-2.5 py-1.5 text-sm font-medium hover:bg-surface-2";
  return (
    <div className="flex items-center gap-1">
      <button type="button" onClick={() => onAdd(30)} className={cn(button, "text-fg-muted hover:text-fg")}>
        +30s
      </button>
      <button
        type="button"
        onClick={onDismiss}
        className={cn(button, strong ? "text-fg" : "text-fg-muted hover:text-fg")}
      >
        Skip
      </button>
    </div>
  );
}

function ProgressLine({ progress, className }: { progress: number; className?: string }) {
  return (
    <div className={cn("h-0.5 bg-border", className)}>
      <div
        className="h-full bg-accent transition-[width] duration-500 ease-linear"
        style={{ width: `${progress * 100}%` }}
      />
    </div>
  );
}

/** Floating pill above the tab bar — the list view. */
export function RestTimer({ rest, onDismiss, onAdd }: RestProps) {
  const { visible, remaining, progress } = useRestCountdown(rest, onDismiss);
  return (
    <AnimatePresence>
      {visible && rest && (
        <motion.div
          key={rest.key}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          className="fixed inset-x-4 bottom-20 z-40 mx-auto max-w-sm overflow-hidden rounded-xl border border-border bg-surface-2/95 backdrop-blur-xl md:inset-x-auto md:right-6 md:bottom-6 md:w-80"
        >
          <div className="flex items-center justify-between px-4 py-2">
            <p className="text-sm font-medium">
              Rest{" "}
              <span className="ml-1 font-semibold text-accent tabular-nums">{formatClock(remaining)}</span>
            </p>
            <RestControls onAdd={onAdd} onDismiss={onDismiss} />
          </div>
          <ProgressLine progress={progress} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Inline panel above the big button — the focus view. */
export function RestPanel({ rest, onDismiss, onAdd }: RestProps) {
  const { visible, remaining, progress } = useRestCountdown(rest, onDismiss);
  return (
    <AnimatePresence initial={false}>
      {visible && rest && (
        <motion.div
          key="rest"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ type: "spring", bounce: 0, duration: 0.3 }}
          className="overflow-hidden"
        >
          <div className="mb-2 overflow-hidden rounded-card bg-surface" role="timer" aria-label="Rest">
            <div className="flex items-center justify-between px-4 py-2">
              <p className="flex items-baseline gap-2">
                <span className="text-[0.8125rem] text-fg-muted">Rest</span>
                <span className="text-2xl font-semibold text-accent tabular-nums">{formatClock(remaining)}</span>
              </p>
              <RestControls onAdd={onAdd} onDismiss={onDismiss} strong />
            </div>
            <ProgressLine progress={progress} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
