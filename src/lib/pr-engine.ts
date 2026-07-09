// Pure PR computation: replay all completed sessions chronologically and
// emit a record every time a best improves. Replaying (instead of patching)
// means edits, deletions, and imports always converge to a correct history.
import type { PersonalRecordType, SetType } from "@prisma/client";
import { epleyOneRepMax, setVolumeKg } from "./formulas";

export type SessionSet = {
  setId: string | null;
  type: SetType;
  weightKg: number | null;
  reps: number;
};

export type Session = {
  workoutId: string;
  date: Date;
  sets: SessionSet[];
};

export type PrRecord = {
  type: PersonalRecordType;
  value: number;
  reps: number | null;
  date: Date;
  workoutId: string;
  setId: string | null;
  /** First record of its type — a starting point, not an achievement. */
  isBaseline: boolean;
};

/** Sessions must be sorted ascending by date. Warm-ups never count. */
export function computePrHistory(sessions: Session[]): PrRecord[] {
  const records: PrRecord[] = [];
  let bestWeight = 0;
  let bestE1rm = 0;
  let bestReps = 0;
  let bestVolume = 0;

  for (const session of sessions) {
    const sets = session.sets.filter((set) => set.type !== "WARMUP");
    if (sets.length === 0) continue;

    let weightSet: SessionSet | null = null;
    let e1rmSet: SessionSet | null = null;
    let e1rmValue = 0;
    let repsSet: SessionSet | null = null;
    let volume = 0;

    for (const set of sets) {
      volume += setVolumeKg(set.weightKg, set.reps);
      if (set.weightKg !== null && set.reps > 0) {
        if (weightSet === null || set.weightKg > (weightSet.weightKg ?? 0)) {
          weightSet = set;
        }
        const e1rm = epleyOneRepMax(set.weightKg, set.reps);
        if (e1rm > e1rmValue) {
          e1rmValue = e1rm;
          e1rmSet = set;
        }
      }
      if (set.reps > (repsSet?.reps ?? 0)) repsSet = set;
    }

    if (weightSet && (weightSet.weightKg ?? 0) > bestWeight) {
      records.push({
        type: "MAX_WEIGHT",
        value: weightSet.weightKg ?? 0,
        reps: weightSet.reps,
        date: session.date,
        workoutId: session.workoutId,
        setId: weightSet.setId,
        isBaseline: bestWeight === 0,
      });
      bestWeight = weightSet.weightKg ?? 0;
    }

    if (e1rmSet && e1rmValue > bestE1rm) {
      records.push({
        type: "MAX_E1RM",
        value: Math.round(e1rmValue * 100) / 100,
        reps: e1rmSet.reps,
        date: session.date,
        workoutId: session.workoutId,
        setId: e1rmSet.setId,
        isBaseline: bestE1rm === 0,
      });
      bestE1rm = e1rmValue;
    }

    if (repsSet && repsSet.reps > bestReps) {
      records.push({
        type: "MAX_REPS",
        value: repsSet.reps,
        reps: null,
        date: session.date,
        workoutId: session.workoutId,
        setId: repsSet.setId,
        isBaseline: bestReps === 0,
      });
      bestReps = repsSet.reps;
    }

    if (volume > bestVolume) {
      records.push({
        type: "MAX_SESSION_VOLUME",
        value: Math.round(volume * 100) / 100,
        reps: null,
        date: session.date,
        workoutId: session.workoutId,
        setId: null,
        isBaseline: bestVolume === 0,
      });
      bestVolume = volume;
    }
  }

  return records;
}
