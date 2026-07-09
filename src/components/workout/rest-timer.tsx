"use client";

// Ambient rest timer: appears after logging a set, counts down, never blocks.
// Duration comes from lib/rest-config so future settings slot in unchanged.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { formatClock } from "@/lib/utils";
import type { RestState } from "./workout-reducer";

export function RestTimer({
  rest,
  onDismiss,
  onAdd,
}: {
  rest: RestState | null;
  onDismiss: () => void;
  onAdd: (seconds: number) => void;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!rest) return;
    const interval = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(interval);
  }, [rest]);

  const remaining = rest
    ? rest.seconds - (now - rest.startedAt) / 1000
    : 0;

  useEffect(() => {
    if (rest && remaining <= 0) onDismiss();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- remaining derives from `now`
  }, [rest, remaining <= 0]);

  const progress = rest ? Math.max(0, remaining / rest.seconds) : 0;

  return (
    <AnimatePresence>
      {rest && remaining > 0 && (
        <motion.div
          key={rest.key}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          className="fixed inset-x-4 bottom-20 z-40 mx-auto max-w-sm overflow-hidden rounded-xl border border-border bg-surface-2/95 backdrop-blur-xl md:inset-x-auto md:right-6 md:bottom-6 md:w-80"
        >
          <div className="flex items-center justify-between px-4 py-2.5">
            <p className="text-sm font-medium">
              Rest{" "}
              <span className="ml-1 font-semibold text-accent tabular-nums">
                {formatClock(remaining)}
              </span>
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onAdd(30)}
                className="rounded-md px-2 py-1 text-xs font-medium text-fg-muted hover:bg-surface hover:text-fg"
              >
                +30s
              </button>
              <button
                type="button"
                onClick={onDismiss}
                className="rounded-md px-2 py-1 text-xs font-medium text-fg-muted hover:bg-surface hover:text-fg"
              >
                Skip
              </button>
            </div>
          </div>
          <div className="h-0.5 bg-border">
            <div
              className="h-full bg-accent transition-[width] duration-500 ease-linear"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
