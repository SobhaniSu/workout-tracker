// Import pipeline types. The parser is pure text → structure; matching and
// validation are separate pure stages so future importers (CSV, other apps)
// reuse everything except the parser.

export type ParsedSetType = "WORKING" | "WARMUP";

export type ParsedSet = {
  type: ParsedSetType;
  weightKg: number | null;
  reps: number;
  raw: string;
  /** Pattern was ambiguous (e.g. "10x10") — surfaced in the preview. */
  lowConfidence: boolean;
  /** Weight is per side ("70kg ps"), kept as written. */
  perSide?: boolean;
};

export type ParsedExercise = {
  rawName: string;
  sets: ParsedSet[];
  /** Becomes the exercise's note in the workout ("per side"). */
  notes: string | null;
  issues: string[];
};

export type ParsedWorkout = {
  /** ISO date (yyyy-mm-dd) or null when the date line couldn't be resolved. */
  date: string | null;
  rawDate: string;
  name: string | null;
  /** Where it took place, from the date line ("28.04.24 Push Kyoto"). */
  location: string | null;
  /** Session length from the date line ("14.03.26 Pull 83min"). */
  durationMin: number | null;
  exercises: ParsedExercise[];
  issues: string[];
};

export type UnmatchedLine = { lineNumber: number; text: string };

export type ParseResult = {
  workouts: ParsedWorkout[];
  unmatchedLines: UnmatchedLine[];
};
