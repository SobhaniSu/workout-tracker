// The analytics spine: every chart, stat, insight, and recommendation is
// derived from one shape — the chronological series of completed sessions
// for an exercise. Services fetch it; these pure modules transform it.
import type { SetType } from "@prisma/client";

export type AnalyticsSet = {
  type: SetType;
  weightKg: number | null;
  reps: number;
};

export type SessionInput = {
  date: Date;
  sets: AnalyticsSet[];
};

export type SessionMetrics = {
  /** Tonnage of non-warm-up sets. */
  volumeKg: number;
  /** Heaviest non-warm-up weight, null for bodyweight-only sessions. */
  topWeightKg: number | null;
  /** Best Epley estimate, null when no weighted sets. */
  bestE1rm: number | null;
  /** Highest reps in a single non-warm-up set. */
  topReps: number;
  totalReps: number;
  workingSets: number;
};

export type MeasuredSession = SessionInput & { metrics: SessionMetrics };
