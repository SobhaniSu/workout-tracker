// Local snapshot of the active session (offline resilience, Level 1).
// Written on every state change, read by the offline page and the
// reload-rescue path. Versioned so stale shapes are discarded, never parsed.
import type { ActiveWorkoutDTO } from "@/types/workout";
import { APP_VERSION } from "./version";

const KEY = "wt-active-snapshot";

export type SessionSnapshot = {
  version: string;
  savedAt: string;
  workout: ActiveWorkoutDTO;
};

export function saveSessionSnapshot(workout: ActiveWorkoutDTO): void {
  try {
    const snapshot: SessionSnapshot = {
      version: APP_VERSION,
      savedAt: new Date().toISOString(),
      workout,
    };
    localStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch {
    // Storage full/unavailable — snapshot is best-effort by design.
  }
}

export function parseSessionSnapshot(raw: string | null): SessionSnapshot | null {
  if (!raw) return null;
  try {
    const snapshot = JSON.parse(raw) as SessionSnapshot;
    if (snapshot.version !== APP_VERSION) return null;
    return snapshot;
  } catch {
    return null;
  }
}

export function readSessionSnapshotRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function loadSessionSnapshot(): SessionSnapshot | null {
  return parseSessionSnapshot(readSessionSnapshotRaw());
}

export function clearSessionSnapshot(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
