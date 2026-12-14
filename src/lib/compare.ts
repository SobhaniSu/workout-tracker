// "vs last time" on a workout's page: how an exercise's top set compares
// with the session before, and a compact summary of that session's sets.
import { formatWeight } from "./utils";

export interface CompareSet {
  type: string; // SetType
  weightKg: number | null; // null = bodyweight
  reps: number;
}

export type SetComparison =
  | { kind: "first" }
  | { kind: "same" }
  | { kind: "weight"; deltaKg: number }
  | { kind: "reps"; delta: number };

/** Heaviest working set, then most reps at that weight. Warm-ups only count if there's nothing else. */
export function topSet<T extends CompareSet>(sets: T[]): T | null {
  const working = sets.filter((set) => set.type !== "WARMUP");
  const pool = working.length > 0 ? working : sets;
  let best: T | null = null;
  for (const set of pool) {
    const weight = set.weightKg ?? 0;
    const bestWeight = best?.weightKg ?? 0;
    if (!best || weight > bestWeight || (weight === bestWeight && set.reps > best.reps)) best = set;
  }
  return best;
}

/**
 * Top set vs the previous session's top set. Weight decides first; at the
 * same weight, reps. Bodyweight counts as 0 kg, so weighted dips after
 * bodyweight dips read "+25 kg".
 */
export function compareTopSets(current: CompareSet[], previous: CompareSet[] | null): SetComparison {
  const now = topSet(current);
  const before = previous ? topSet(previous) : null;
  if (!now || !before) return { kind: "first" };
  const deltaKg = Math.round(((now.weightKg ?? 0) - (before.weightKg ?? 0)) * 100) / 100;
  if (deltaKg !== 0) return { kind: "weight", deltaKg };
  const delta = now.reps - before.reps;
  return delta === 0 ? { kind: "same" } : { kind: "reps", delta };
}

const MINUS = "−";

export function describeComparison(comparison: SetComparison): {
  label: string;
  tone: "up" | "down" | "neutral";
} {
  switch (comparison.kind) {
    case "first":
      return { label: "First time", tone: "neutral" };
    case "same":
      return { label: "Same as last time", tone: "neutral" };
    case "weight": {
      const { deltaKg } = comparison;
      const amount = formatWeight(Math.abs(deltaKg));
      return deltaKg > 0
        ? { label: `+${amount} kg`, tone: "up" }
        : { label: `${MINUS}${amount} kg`, tone: "down" };
    }
    case "reps": {
      const { delta } = comparison;
      const amount = `${Math.abs(delta)} ${Math.abs(delta) === 1 ? "rep" : "reps"}`;
      return delta > 0
        ? { label: `+${amount}`, tone: "up" }
        : { label: `${MINUS}${amount}`, tone: "down" };
    }
  }
}

/**
 * "50 kg × 6, 5, 5" — consecutive sets at one weight share it; other
 * weights are separated by " · ". Warm-ups are left out.
 */
export function formatSetsCompact(sets: CompareSet[]): string {
  const groups: { weightKg: number | null; reps: number[] }[] = [];
  for (const set of sets) {
    if (set.type === "WARMUP") continue;
    const last = groups.at(-1);
    if (last && last.weightKg === set.weightKg) last.reps.push(set.reps);
    else groups.push({ weightKg: set.weightKg, reps: [set.reps] });
  }
  return groups
    .map(({ weightKg, reps }) =>
      `${weightKg ? `${formatWeight(weightKg)} kg` : "BW"} × ${reps.join(", ")}`,
    )
    .join(" · ");
}
