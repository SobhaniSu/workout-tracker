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
  {
    // Real notes chunk (2026-12), verbatim. Before 1.1.3 every line was
    // unreadable: date lines carry the title ("11.11.23Push"), sets use
    // weight×reps×sets groups and sets×average reps ("3*6,33").
    name: "real notes chunk: dated titles, rep groups, average reps",
    text: `11.11.23Push

Bankdrücken 90kg*6*2 100kg*3*2
Schulterdrücken 32kg
Incline Bench Smith 75kg 3*6,33
Seitheben 22kg 3*10,33
Dipp 3*10,66
Trizepsdrücken 95kg*6 70kg 2*8,5

13.11.23 Beine

Kniebeuge 120kg*6 140kg 3*5,33
Beinstrecker 105kg 3*13
RDL KH 50kg 3*8,66

15.11.23 Pull

Tbar Row 90kg 3*7,33
Rudern 100kg 3*10,66
Chin Ups 4*6,5
Reverse Butterfly 70kg 3*10,66
Bizeps Curls 22kg 3*7,66`,
    verify: (result) => {
      const fmt = (sets: { weightKg: number | null; reps: number }[]) =>
        sets.map((s) => `${s.weightKg ?? "BW"}x${s.reps}`).join(" ");

      expect(result.unmatchedLines).toEqual([]);
      expect(result.workouts.map((w) => [w.date, w.name])).toEqual([
        ["2023-11-11", "Push"],
        ["2023-11-13", "Beine"],
        ["2023-11-15", "Pull"],
      ]);

      const [push, legs, pull] = result.workouts;
      expect(push.issues).toEqual([
        "Schulterdrücken: weight without reps (“32kg”) — skipped",
      ]);
      expect(push.exercises.map((e) => [e.rawName, fmt(e.sets)])).toEqual([
        ["Bankdrücken", "90x6 90x6 100x3 100x3"],
        ["Incline Bench Smith", "75x7 75x6 75x6"],
        ["Seitheben", "22x11 22x10 22x10"],
        ["Dipp", "BWx11 BWx11 BWx10"],
        ["Trizepsdrücken", "95x6 70x9 70x8"],
      ]);
      expect(legs.exercises.map((e) => [e.rawName, fmt(e.sets)])).toEqual([
        ["Kniebeuge", "120x6 140x6 140x5 140x5"],
        ["Beinstrecker", "105x13 105x13 105x13"],
        ["RDL KH", "50x9 50x9 50x8"],
      ]);
      expect(pull.exercises.map((e) => [e.rawName, fmt(e.sets)])).toEqual([
        ["Tbar Row", "90x8 90x7 90x7"],
        ["Rudern", "100x11 100x11 100x10"],
        ["Chin Ups", "BWx7 BWx7 BWx6 BWx6"],
        ["Reverse Butterfly", "70x11 70x11 70x10"],
        ["Bizeps Curls", "22x8 22x8 22x7"],
      ]);
    },
  },
  {
    // Found importing the rest of the real notes (2026-12-13): joined
    // per-set reps after a "*" ("3*655" = 6, 5, 5) were read as 655 reps,
    // which the preview showed and the commit then rejected (reps > 200).
    name: "joined per-set reps after a set count or weight",
    text: `20.11.23 Push
Dipp 3*655
Bankdrücken 80kg*8 100kg 3*655
Kniebeuge 100kg*8 120kg*555
Schrägbankdrücken 70kg 3*101010
Crunches 3*80`,
    verify: (result) => {
      const fmt = (sets: { weightKg: number | null; reps: number }[]) =>
        sets.map((s) => `${s.weightKg ?? "BW"}x${s.reps}`).join(" ");
      expect(result.unmatchedLines).toEqual([]);
      const exercises = result.workouts[0].exercises;
      expect(exercises.map((e) => [e.rawName, fmt(e.sets)])).toEqual([
        ["Dipp", "BWx6 BWx5 BWx5"],
        ["Bankdrücken", "80x8 100x6 100x5 100x5"],
        ["Kniebeuge", "100x8 120x5 120x5 120x5"],
        ["Schrägbankdrücken", "70x10 70x10 70x10"],
        ["Crunches", "BWx80 BWx80 BWx80"],
      ]);
      // 80 reps is plausible but unusual: imported, marked for a check.
      expect(exercises[4].sets.every((s) => s.lowConfidence)).toBe(true);
    },
  },
  {
    // Real notes from a trip (2026-12-13), verbatim: location after the
    // workout name on the date line, reps after each weight, "45kg10",
    // pounds on cable machines, bodyweight runs without a weight.
    name: "travel notes: location on the date line, lbs, reps per weight",
    text: `26.04.24 Legs Osaka
Squats 100kg 10128
Leg extensions 135kg 131312
RDL DB 50kg 958
Calf Raises

28.04.24 Push Kyoto
Bench Press 80kg*8 100kg*32 60kg 12
Butterfly 95kg 66
Incline Smith Press 60kg 61110
Lateral Raises 16kg 161516
Triceps Pushdowns 32.6kg 1110
Overhead DB Triceps 36kg 5 30kg 5

29.04.24 Pull Kyoto
Tbar Row 55kg 76 45kg10
Close Grip Lat Pulldowns 93kg 67
Cable Row 75kg 995
One arm Cable concentrated Rows 10 10
Biceps Curls 26kg 66 16kg 8
Reverse Butterfly 91kg 6 77kg 1210

01.05.24 Shoulder Arms Odawara
DB Shoulder Presss 34kg 4442
Triceps Pushdowns 150lbs 15 170lbs 11 180lbs 9
Lateral Raises 16kg 171716
Biceps Curls 26kg 666
Dips 1413`,
    verify: (result) => {
      const fmt = (sets: { weightKg: number | null; reps: number }[]) =>
        sets.map((s) => `${s.weightKg ?? "BW"}x${s.reps}`).join(" ");
      expect(result.unmatchedLines).toEqual([]);
      expect(result.workouts.map((w) => [w.date, w.name, w.location])).toEqual([
        ["2024-04-26", "Legs", "Osaka"],
        ["2024-04-28", "Push", "Kyoto"],
        ["2024-04-29", "Pull", "Kyoto"],
        ["2024-05-01", "Shoulder Arms", "Odawara"],
      ]);
      const [legs, push, pull, arms] = result.workouts;
      expect(legs.exercises.map((e) => [e.rawName, fmt(e.sets)])).toEqual([
        ["Squats", "100x10 100x12 100x8"],
        ["Leg extensions", "135x13 135x13 135x12"],
        ["RDL DB", "50x9 50x5 50x8"],
      ]);
      expect(legs.issues).toEqual(["No sets found for “Calf Raises”"]);
      expect(push.exercises.map((e) => [e.rawName, fmt(e.sets)])).toEqual([
        ["Bench Press", "80x8 100x3 100x2 60x12"],
        ["Butterfly", "95x6 95x6"],
        ["Incline Smith Press", "60x6 60x11 60x10"],
        ["Lateral Raises", "16x16 16x15 16x16"],
        ["Triceps Pushdowns", "32.6x11 32.6x10"],
        ["Overhead DB Triceps", "36x5 30x5"],
      ]);
      // "*32" could be 32 reps or 3 then 2: read as joined, marked for a check.
      expect(push.exercises[0].sets.map((s) => s.lowConfidence)).toEqual([
        false, true, true, false,
      ]);
      expect(pull.exercises.map((e) => [e.rawName, fmt(e.sets)])).toEqual([
        ["Tbar Row", "55x7 55x6 45x10"],
        ["Close Grip Lat Pulldowns", "93x6 93x7"],
        ["Cable Row", "75x9 75x9 75x5"],
        ["One arm Cable concentrated Rows", "BWx10 BWx10"],
        ["Biceps Curls", "26x6 26x6 16x8"],
        ["Reverse Butterfly", "91x6 77x12 77x10"],
      ]);
      expect(arms.exercises.map((e) => [e.rawName, fmt(e.sets)])).toEqual([
        ["DB Shoulder Presss", "34x4 34x4 34x4 34x2"],
        ["Triceps Pushdowns", "68x15 77.1x11 81.6x9"], // lbs → kg
        ["Lateral Raises", "16x17 16x17 16x16"],
        ["Biceps Curls", "26x6 26x6 26x6"],
        ["Dips", "BWx14 BWx13"],
      ]);
    },
  },
  {
    // Real timed notes (2026-12-13), verbatim: duration on the date line,
    // "ps" (pro Seite) marking a per-side weight on a plate-loaded machine.
    name: "timed workout with a per-side weight",
    text: `14.03.26 Pull  83min
Tbar row 80kg 889
Lat pulldowns 100kg 898
Machine rows 70kg ps 1199
Reverse butterfly 85kg 11109
Incline biceps curls 24kg 766`,
    verify: (result) => {
      const fmt = (sets: { weightKg: number | null; reps: number }[]) =>
        sets.map((s) => `${s.weightKg ?? "BW"}x${s.reps}`).join(" ");
      expect(result.unmatchedLines).toEqual([]);
      const [pull] = result.workouts;
      expect([pull.date, pull.name, pull.location, pull.durationMin]).toEqual([
        "2026-03-14", "Pull", null, 83,
      ]);
      expect(pull.exercises.map((e) => [e.rawName, fmt(e.sets), e.notes])).toEqual([
        ["Tbar row", "80x8 80x8 80x9", null],
        ["Lat pulldowns", "100x8 100x9 100x8", null],
        ["Machine rows", "70x11 70x9 70x9", "per side"], // kept as written
        ["Reverse butterfly", "85x11 85x10 85x9", null],
        ["Incline biceps curls", "24x7 24x6 24x6", null],
      ]);
      expect(pull.exercises.flatMap((e) => e.sets).some((s) => s.lowConfidence)).toBe(false);
    },
  },
  {
    // Same import: a value the commit would reject must surface in the
    // preview as an unreadable line, never as sets.
    name: "values outside the import limits are unreadable, not imported",
    text: `21.11.23 Mix
Seilspringen 3*500
Beinpresse 1200kg 3*10
Bankdrücken 100kg 10/0/8
Klimmzüge 3*1210`,
    verify: (result) => {
      expect(result.unmatchedLines.map((l) => l.text)).toEqual([
        "Seilspringen 3*500",
        "Beinpresse 1200kg 3*10",
        "Bankdrücken 100kg 10/0/8",
      ]);
      // Splits uniquely into 1, 2, 10: kept, but flagged as a likely typo.
      const pullUps = result.workouts[0].exercises.find((e) => e.rawName === "Klimmzüge");
      expect(pullUps?.sets.map((s) => s.reps)).toEqual([1, 2, 10]);
      expect(pullUps?.sets.every((s) => s.lowConfidence)).toBe(true);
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
