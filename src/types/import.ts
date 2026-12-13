import type { ParsedSetType, UnmatchedLine } from "@/lib/import/types";

export type ImportSetDTO = {
  type: ParsedSetType;
  weightKg: number | null;
  reps: number;
  raw: string;
  lowConfidence: boolean;
};

export type ImportExerciseDTO = {
  key: string;
  rawName: string;
  exerciseId: string | null;
  matchedVia: "name" | "alias" | null;
  suggestion: { id: string; name: string } | null;
  sets: ImportSetDTO[];
  notes: string | null;
  issues: string[];
};

export type ImportWorkoutStatus = "ready" | "needs-review" | "duplicate";

export type ImportWorkoutDTO = {
  key: string;
  date: string | null;
  rawDate: string;
  name: string | null;
  location: string | null;
  durationMin: number | null;
  status: ImportWorkoutStatus;
  issues: string[];
  exercises: ImportExerciseDTO[];
};

export type ImportPreviewDTO = {
  workouts: ImportWorkoutDTO[];
  totals: {
    workouts: number;
    ready: number;
    needsReview: number;
    duplicates: number;
    sets: number;
  };
  unmatchedLines: UnmatchedLine[];
};

export type ImportCommitResultDTO = {
  created: number;
  skipped: number;
  exercisesCreated: number;
  /** Name mappings remembered for future imports. */
  aliasesLearned: number;
  batchId: string;
};
