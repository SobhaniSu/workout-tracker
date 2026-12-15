// Serializable shapes shared between server services and client components.
// Dates cross the boundary as ISO strings.
import type { Recommendation } from "@/lib/analytics/recommendation";
import type { MuscleGroup, PersonalRecordType, SetType } from "@prisma/client";

export type SetDTO = {
  id: string;
  order: number;
  type: SetType;
  reps: number;
  weightKg: number | null;
  rpe: number | null;
  notes: string | null;
  completed: boolean;
};

export type LastSessionDTO = {
  date: string;
  sets: { type: SetType; weightKg: number | null; reps: number }[];
} | null;

export type EntryDTO = {
  id: string;
  order: number;
  supersetGroup: number | null;
  notes: string | null;
  exercise: { id: string; name: string; equipment: string | null };
  sets: SetDTO[];
  /** Same exercise, most recent completed session — shown as context and used for prefill. */
  lastSession: LastSessionDTO;
  /** Why the planned values are what they are (null without history). */
  recommendation: Recommendation | null;
};

export type ActiveWorkoutDTO = {
  id: string;
  name: string;
  location: string | null;
  startedAt: string;
  notes: string | null;
  completed: boolean;
  durationMin: number | null;
  entries: EntryDTO[];
};

export type HistoryItemDTO = {
  id: string;
  name: string;
  location: string | null;
  date: string;
  durationMin: number | null;
  exerciseCount: number;
  setCount: number;
  volumeKg: number;
  prCount: number;
};

export type LibraryExerciseDTO = {
  id: string;
  name: string;
  equipment: string | null;
  primaryMuscles: MuscleGroup[];
  aliases: string[];
};

/** A change vs the previous session, ready to show (lib/compare.ts). */
export type ChangeDTO = { label: string; tone: "up" | "down" | "neutral" };

/** One row of the Exercises tab ("yours first", lib/library.ts). */
export type LibraryEntryDTO = {
  id: string;
  name: string;
  aliases: string[];
  group: "recent" | "earlier" | "new";
  /** Formatted on the server in the user's zone: "Today · 50 kg × 6",
   * "12 sessions · last Oct 2025", "Chest, Triceps · Barbell". */
  detail: string;
  /** Latest session vs the one before (recent exercises only). */
  change: ChangeDTO | null;
};

export type StartSourceDTO = {
  id: string;
  name: string;
  date: string;
  /** "Today", "Yesterday", "Sat 12 Dec" — formatted on the server in the user's zone. */
  dateLabel: string;
  exerciseNames: string[];
  setCount: number;
};

/** A finished workout's read-only page, with each exercise's previous session. */
export type WorkoutDetailDTO = {
  id: string;
  name: string;
  location: string | null;
  notes: string | null;
  date: string;
  completed: boolean;
  durationMin: number | null;
  entries: {
    id: string;
    exercise: { id: string; name: string };
    notes: string | null;
    supersetGroup: number | null;
    sets: {
      id: string;
      type: SetType;
      weightKg: number | null;
      reps: number;
      rpe: number | null;
      /** Records this set holds (baselines excluded). */
      records: PersonalRecordType[];
    }[];
    /** The same exercise's session before this workout (strictly earlier). */
    previous: { date: string; sets: { type: SetType; weightKg: number | null; reps: number }[] } | null;
  }[];
};

/** The split due next in the user's rotation (lib/next-up.ts), as its latest session. */
export type NextUpDTO = {
  workoutId: string;
  name: string;
  date: string;
  durationMin: number | null;
  exerciseCount: number;
};

export type StartSourcesDTO = {
  active: { id: string; name: string } | null;
  lastWorkout: StartSourceDTO | null;
  recents: StartSourceDTO[];
  templates: { id: string; name: string; exerciseCount: number }[];
};

export type WorkoutSummaryDTO = {
  id: string;
  name: string;
  durationMin: number;
  exerciseCount: number;
  totalSets: number;
  totalVolumeKg: number;
  /** Only records that beat an existing one — baselines are never celebrated. */
  prs: {
    exerciseName: string;
    type: PersonalRecordType;
    value: number;
    reps: number | null;
  }[];
  /** Exercises whose first-ever records were established this session. */
  baselineCount: number;
  completedGoals: { id: string; title: string }[];
  /** What the engine suggests for next time, computed after this session. */
  nextRecommendations: {
    exerciseName: string;
    action: Recommendation["action"];
    targetWeightKg: number | null;
    targetReps: number;
  }[];
};

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };
