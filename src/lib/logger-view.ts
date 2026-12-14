// The logger (v1.6): what one exercise looks like mid-workout — which set
// is next and what it's called, how the exercise compares with last time,
// and what the one big button does right now. Pure, so the screen stays a
// thin shell over the reducer and these rules are tested.
import type { ChangeDTO, EntryDTO } from "@/types/workout";
import { compareTopSets, describeComparison, formatSet, formatSetsCompact } from "./compare";
import { setTypeLabels } from "./utils";

/** Index of the first set not logged yet, or -1. */
export function nextSetIndex(entry: EntryDTO): number {
  return entry.sets.findIndex((set) => !set.completed);
}

export function entryProgress(entry: EntryDTO): { done: number; total: number } {
  return {
    done: entry.sets.filter((set) => set.completed).length,
    total: entry.sets.length,
  };
}

/** Every set logged (an exercise without sets isn't done, it's empty). */
export function isEntryDone(entry: EntryDTO): boolean {
  return entry.sets.length > 0 && nextSetIndex(entry) === -1;
}

/** "Warm-up", "Drop set", "Set 2 of 3" — numbered among working sets. */
export function setHeading(entry: EntryDTO, index: number): string {
  const set = entry.sets[index];
  if (!set) return "";
  if (set.type === "WARMUP") return "Warm-up";
  if (set.type === "DROPSET") return "Drop set";
  const labels = setTypeLabels(entry.sets.map((s) => s.type));
  const working = entry.sets.filter((s) => s.type === "WORKING").length;
  return `Set ${labels[index]} of ${working}`;
}

/** The logged sets vs last session, double-progression style ("+2 reps"). */
export function entryChange(entry: EntryDTO): ChangeDTO | null {
  const logged = entry.sets.filter((set) => set.completed);
  if (logged.length === 0) return null;
  return describeComparison(compareTopSets(logged, entry.lastSession?.sets ?? null));
}

/** Last session's sets: "45 kg × 6, 6, 5". */
export function lastLabel(entry: EntryDTO): string | null {
  const text = entry.lastSession ? formatSetsCompact(entry.lastSession.sets) : "";
  return text || null;
}

/** The engine's target: "45 kg × 7", or "12 reps" for bodyweight. */
export function targetLabel(entry: EntryDTO): string | null {
  const target = entry.recommendation;
  if (!target) return null;
  return target.targetWeightKg !== null
    ? formatSet({ weightKg: target.targetWeightKg, reps: target.targetReps })
    : `${target.targetReps} reps`;
}

/** Logged sets so far, compact: "45 kg × 7, 7". */
export function loggedLabel(entry: EntryDTO): string {
  return formatSetsCompact(entry.sets.filter((set) => set.completed));
}

export type PrimaryAction =
  | { kind: "log"; setIndex: number; label: string }
  | { kind: "add-set" }
  | { kind: "next"; entryId: string; name: string }
  | { kind: "finish" };

/**
 * The big button: log the next set of this exercise; once it's done, go to
 * the next exercise with sets left (forward first, then wrapping round to
 * any skipped one); when nothing is left, finish.
 */
export function primaryAction(entries: EntryDTO[], currentId: string): PrimaryAction {
  const index = entries.findIndex((entry) => entry.id === currentId);
  const current = entries[index];
  if (!current) return { kind: "finish" };

  const next = nextSetIndex(current);
  if (next >= 0) {
    const set = current.sets[next];
    // "Log set 2 · 45 kg × 7", "Log warm-up · 20 kg × 10"
    const name = setHeading(current, next).replace(/ of \d+$/, "").toLowerCase();
    return { kind: "log", setIndex: next, label: `Log ${name} · ${formatSet(set)}` };
  }
  if (current.sets.length === 0) return { kind: "add-set" };

  const following = [...entries.slice(index + 1), ...entries.slice(0, index)].find(
    (entry) => nextSetIndex(entry) >= 0,
  );
  return following
    ? { kind: "next", entryId: following.id, name: following.exercise.name }
    : { kind: "finish" };
}
