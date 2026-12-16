"use client";

// Offline fallback (precached by the service worker). Read-only by design:
// logging requires the server; this page proves the data is safe and shows
// the local snapshot of an in-progress session if one exists.
import { CloudOff, RefreshCw } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import {
  parseSessionSnapshot,
  readSessionSnapshotRaw,
} from "@/lib/session-snapshot";
import { formatWeight } from "@/lib/utils";

const noopSubscribe = () => () => {};

export default function OfflinePage() {
  const raw = useSyncExternalStore(
    noopSubscribe,
    readSessionSnapshotRaw,
    () => null,
  );
  const snapshot = useMemo(() => parseSessionSnapshot(raw), [raw]);

  return (
    <div className="mx-auto max-w-sm pt-10 text-center">
      <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-surface-2">
        <CloudOff className="size-6 text-fg-muted" />
      </span>
      <h1 className="text-xl font-semibold tracking-tight">You’re offline</h1>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted">
        Every set you logged is already saved on the server. Reconnect to
        keep training.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-5 inline-flex items-center gap-2 rounded-field bg-accent px-4 py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover"
      >
        <RefreshCw className="size-4" />
        Try again
      </button>

      {snapshot && (
        <div className="mt-8 rounded-card border border-border bg-surface p-4 text-left">
          <p className="text-xs font-medium tracking-wide text-fg-subtle uppercase">
            Your session (local snapshot)
          </p>
          <p className="mt-1 text-sm font-semibold">{snapshot.workout.name}</p>
          <div className="mt-2 space-y-1.5">
            {snapshot.workout.entries.map((entry) => (
              <p key={entry.id} className="text-sm text-fg-muted">
                {entry.exercise.name}{" "}
                <span className="text-fg-subtle tabular-nums">
                  {entry.sets
                    .filter((set) => set.completed)
                    .map((set) =>
                      set.weightKg !== null
                        ? `${formatWeight(set.weightKg)}×${set.reps}`
                        : `${set.reps}`,
                    )
                    .join(" · ") || "no sets logged yet"}
                </span>
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
