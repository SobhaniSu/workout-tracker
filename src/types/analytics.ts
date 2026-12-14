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
  /** "December 2026", in the user's zone. */
  label: string;
  workouts: number;
  events: TimelineEventDTO[];
};

/** A page of whole months; `nextCursor` loads the months before it. */
export type TimelinePageDTO = {
  months: TimelineMonthDTO[];
  nextCursor: string | null;
};
