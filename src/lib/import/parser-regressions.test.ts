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
];

describe("parser regressions", () => {
  for (const regression of REGRESSIONS) {
    it(regression.name, () => {
      regression.verify(parseNotesText(regression.text, { now: NOW }));
    });
  }
});
