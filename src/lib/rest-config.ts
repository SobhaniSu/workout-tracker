// Rest timer resolution. Deliberately a function, not a constant: future
// settings (per-exercise rest, per-type overrides, disabled) plug in here
// without touching the timer UI.
import type { SetType } from "@prisma/client";

export type RestConfig = {
  enabled: boolean;
  warmupSec: number;
  workingSec: number;
  dropsetSec: number;
};

export const DEFAULT_REST_CONFIG: RestConfig = {
  enabled: true,
  warmupSec: 60,
  workingSec: 120,
  dropsetSec: 120,
};

/** Seconds of rest after a logged set, or null when no timer should run. */
export function resolveRestSeconds(
  setType: SetType,
  config: RestConfig = DEFAULT_REST_CONFIG,
): number | null {
  if (!config.enabled) return null;
  switch (setType) {
    case "WARMUP":
      return config.warmupSec;
    case "DROPSET":
      return config.dropsetSec;
    default:
      return config.workingSec;
  }
}
