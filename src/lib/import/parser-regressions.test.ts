// Permanent regression suite for the Notes parser.
//
// Workflow: whenever a genuine edge case appears while importing real
// history, paste the offending snippet here with the expected outcome.
// The parser only ever gets more robust — never silently less.
import { describe, expect, it } from "vitest";
import { parseNotesText } from "./notes-parser";

const NOW = new Date(2026, 6, 9);

type Regression = {
  name: string;
  text: string;
  verify: (result: ReturnType<typeof parseNotesText>) => void;
};

const REGRESSIONS: Regression[] = [
  {
    // Found during M5 verification: single-word exercise directly after a
    // date was swallowed as the workout title.
    name: "lone exercise after date is not a title",
    text: "16.03.2023\nKlimmzüge\n3x8",
    verify: (result) => {
      expect(result.workouts[0].exercises[0].rawName).toBe("Klimmzüge");
    },
  },
  {
    // Found during M5 verification: trailing junk digits turned prose into
    // a phantom exercise, silently moving subsequent sets.
    name: "prose with digits is isolated, not treated as an exercise",
    text: "15.03.2023\nLat Pulldown\n3x10 @ 55kg\nrandom scribble 999???",
    verify: (result) => {
      const workout = result.workouts[0];
      expect(workout.exercises).toHaveLength(1);
      expect(
        workout.exercises[0].issues.some((i) => i.includes("random scribble")),
      ).toBe(true);
    },
  },
  {
    // German decimal commas inside pair sequences.
    name: "plate-fraction commas survive pair sequences",
    text: "01.02.2023\nBankdrücken\n82,5x8 82,5x8 77,5x6",
    verify: (result) => {
      const sets = result.workouts[0].exercises[0].sets;
      expect(sets.map((s) => s.weightKg)).toEqual([82.5, 82.5, 77.5]);
    },
  },
  {
    // Year rollover: a December entry parsed in January must not land in
    // the future.
    name: "missing year never lands in the future",
    text: "28.12.\nDeadlift\n100x5",
    verify: (result) => {
      expect(result.workouts[0].date).toBe("2025-12-28");
    },
  },
  {
    // Real notes (2026-12): name, weight, sets*reps on one line.
    name: "inline name + weight + sets*reps",
    text: "12.03.2024\nBankdrücken 100kg 3*10",
    verify: (result) => {
      const exercise = result.workouts[0].exercises[0];
      expect(exercise.rawName).toBe("Bankdrücken");
      expect(exercise.sets.map((s) => `${s.weightKg}x${s.reps}`)).toEqual([
        "100x10",
        "100x10",
        "100x10",
      ]);
    },
  },
  {
    // Real notes (2026-12): "101010" = three sets of 10, reps written joined.
    name: "inline name + weight + joined per-set reps",
    text: "12.03.2024\nBankdrücken 100 kg 101010",
    verify: (result) => {
      const exercise = result.workouts[0].exercises[0];
      expect(exercise.rawName).toBe("Bankdrücken");
      expect(exercise.sets.map((s) => s.reps)).toEqual([10, 10, 10]);
      expect(exercise.sets.every((s) => s.weightKg === 100)).toBe(true);
      expect(exercise.sets.some((s) => s.lowConfidence)).toBe(false);
      expect(result.unmatchedLines).toEqual([]);
    },
  },
];

describe("parser regressions", () => {
  for (const regression of REGRESSIONS) {
    it(regression.name, () => {
      regression.verify(parseNotesText(regression.text, { now: NOW }));
    });
  }
});
