// Serializable analytics shapes crossing the server/client boundary.
import type { LifetimeStats } from "@/lib/analytics/exercise-stats";
import type { ExerciseInsight } from "@/lib/analytics/progress";
import type { Recommendation } from "@/lib/analytics/recommendation";
import type {
  EquipmentType,
  ExerciseCategory,
  MuscleGroup,
  MuscleRole,
  PersonalRecordType,
  SetType,
} from "@prisma/client";

export type SessionPointDTO = {
  workoutId: string;
  workoutName: string;
  date: string;
  sets: {
    type: SetType;
    weightKg: number | null;
    reps: number;
    rpe: number | null;
  }[];
  volumeKg: number;
  topWeightKg: number | null;
  bestE1rm: number | null;
  topReps: number;
  totalReps: number;
  workingSets: number;
  notes: string | null;
};

export type CurrentPRDTO = {
  type: PersonalRecordType;
  value: number;
  reps: number | null;
  date: string;
};

export type ExerciseAnalyticsDTO = {
  exercise: {
    id: string;
    name: string;
    category: ExerciseCategory;
    equipment: EquipmentType | null;
    notes: string | null;
    muscles: { muscle: MuscleGroup; role: MuscleRole }[];
  };
  /** Chronological ascending — charts and history derive from this. */
  sessions: SessionPointDTO[];
  stats: LifetimeStats | null;
  currentPRs: CurrentPRDTO[];
  insights: ExerciseInsight[];
  recommendation: Recommendation | null;
};

export type DashboardInsightDTO = {
  type:
    | "pr"
    | "recommendation"
    | "improvement"
    | "neglect"
    | "balance"
    | "consistency";
  tone: "positive" | "neutral" | "warning";
  message: string;
  detail?: string;
  href?: string;
};

// The timeline is a union by design: future event kinds (body metrics,
// photos, goal milestones) extend the union without touching the layout.
export type TimelineEventDTO = {
  kind: "workout";
  id: string;
  date: string;
  /** Date column, already in the user's zone: "Mon" / 14. */
  weekday: string;
  dayOfMonth: number;
  name: string;
  location: string | null;
  durationMin: number | null;
  exerciseCount: number;
  setCount: number;
  notes: string | null;
  /** Records set (baselines excluded). */
  prCount: number;
};

export type TimelineMonthDTO = {
  /** "2026-12" — stable across pages; the label is for display only. */
  key: string;
  /** "December 2026", in the user's zone. */
  label: string;
  workouts: number;
  events: TimelineEventDTO[];
};

/** A page of whole months; `nextCursor` loads the months before it. */
export type TimelinePageDTO = {
  months: TimelineMonthDTO[];
  nextCursor: string | null;
  /** The zone the months were cut in; later pages are asked for in the same one. */
  timeZone: string;
};

// ── Progress tab (v1.5) ───────────────────────────────────────────────

export type ProgressPeriod = "month" | "quarter" | "year";

/** One chart bar: a day (month view), a week (quarter) or a month (year). */
export type ProgressBucketDTO = {
  startMs: number;
  /** "14 Dec", "6 Oct", "Jan" */
  label: string;
  volumeKg: number;
  sets: number;
  reps: number;
  /** Workouts in the bucket. */
  sessions: number;
};

export type ProgressStatDTO = { current: number; previous: number };

/** New records of one exercise in one workout, folded into one row. */
export type ProgressRecordRowDTO = {
  key: string;
  exerciseId: string;
  name: string;
  date: string;
  /** The headline record: "102.75 kg × 10", "15 reps". */
  value: string;
  /** What the headline is: "Heaviest", "Est. 1RM" (a heaviest set usually brings an Est. 1RM too). */
  kind: string;
};

/** An exercise whose best set beat the comparison span's best. */
export type ProgressMoverDTO = {
  exerciseId: string;
  name: string;
  /** "45 kg × 5" → "47.5 kg × 6" */
  from: string;
  to: string;
  /** "+9%" for weighted sets, "+3 reps" for bodyweight. */
  change: string;
};

export type ProgressReviewDTO = {
  period: ProgressPeriod;
  /** "December", "Q4", "2026" — shown as "December so far". */
  title: string;
  /** What "previous" covers: "1–14 Nov", or "November" when complete. */
  compareLabel: string;
  workouts: ProgressStatDTO;
  volumeKg: ProgressStatDTO;
  records: ProgressStatDTO;
  buckets: ProgressBucketDTO[];
  recordRows: ProgressRecordRowDTO[];
  movers: ProgressMoverDTO[];
};
