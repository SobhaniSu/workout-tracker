// "vs last time" (workout page, Exercises tab, exercise history): how a
// session compares with the one before, and compact set summaries.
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

/** Working sets; warm-ups only count if there's nothing else. */
function countedSets<T extends CompareSet>(sets: T[]): T[] {
  const working = sets.filter((set) => set.type !== "WARMUP");
  return working.length > 0 ? working : sets;
}

/** Heaviest working set, then most reps at that weight. */
export function topSet<T extends CompareSet>(sets: T[]): T | null {
  let best: T | null = null;
  for (const set of countedSets(sets)) {
    const weight = set.weightKg ?? 0;
    const bestWeight = best?.weightKg ?? 0;
    if (!best || weight > bestWeight || (weight === bestWeight && set.reps > best.reps)) best = set;
  }
  return best;
}

function repsAt(sets: CompareSet[], weightKg: number): number {
  return countedSets(sets)
    .filter((set) => (set.weightKg ?? 0) === weightKg)
    .reduce((sum, set) => sum + set.reps, 0);
}

/**
 * This session vs the previous one, the way double progression works: the
 * top weight decides first; at the same top weight, the total reps done at
 * it (50 × 6, 5, 5 after 50 × 5, 5, 4 is "+2 reps"). Bodyweight counts as
 * 0 kg, so weighted dips after bodyweight dips read "+25 kg".
 */
export function compareTopSets(current: CompareSet[], previous: CompareSet[] | null): SetComparison {
  const now = topSet(current);
  const before = previous ? topSet(previous) : null;
  if (!now || !before || !previous) return { kind: "first" };
  const deltaKg = Math.round(((now.weightKg ?? 0) - (before.weightKg ?? 0)) * 100) / 100;
  if (deltaKg !== 0) return { kind: "weight", deltaKg };
  const weight = now.weightKg ?? 0;
  const delta = repsAt(current, weight) - repsAt(previous, weight);
  return delta === 0 ? { kind: "same" } : { kind: "reps", delta };
}

const MINUS = "−";

/** "50 kg × 6", "BW × 14". */
export function formatSet(set: { weightKg: number | null; reps: number }): string {
  return `${set.weightKg ? `${formatWeight(set.weightKg)} kg` : "BW"} × ${set.reps}`;
}

export function describeComparison(comparison: SetComparison): {
  label: string;
  tone: "up" | "down" | "neutral";
} {
  switch (comparison.kind) {
    case "first":
      return { label: "First time", tone: "neutral" };
    case "same":
      return { label: "Same", tone: "neutral" };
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
