// Human-readable labels for schema enums. `import type` keeps Prisma out of
// client bundles; Record<Enum, string> makes TypeScript enforce completeness
// whenever a new enum value is added to the schema.
import type {
  EquipmentType,
  ExerciseCategory,
  MuscleGroup,
  PersonalRecordType,
  SetType,
} from "@prisma/client";

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  CHEST: "Chest",
  UPPER_CHEST: "Upper Chest",
  LATS: "Lats",
  TRAPS: "Traps",
  FRONT_DELTS: "Front Delts",
  SIDE_DELTS: "Side Delts",
  REAR_DELTS: "Rear Delts",
  BICEPS: "Biceps",
  TRICEPS: "Triceps",
  FOREARMS: "Forearms",
  ABS: "Abs",
  OBLIQUES: "Obliques",
  LOWER_BACK: "Lower Back",
  GLUTES: "Glutes",
  QUADS: "Quads",
  HAMSTRINGS: "Hamstrings",
  ADDUCTORS: "Adductors",
  CALVES: "Calves",
};

export const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  BARBELL: "Barbell",
  DUMBBELL: "Dumbbell",
  MACHINE: "Machine",
  CABLE: "Cable",
  BODYWEIGHT: "Bodyweight",
  KETTLEBELL: "Kettlebell",
  BAND: "Band",
  OTHER: "Other",
};

export const CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  STRENGTH: "Strength",
  CARDIO: "Cardio",
  MOBILITY: "Mobility",
};

export const SET_TYPE_LABELS: Record<SetType, string> = {
  WARMUP: "Warm-up",
  WORKING: "Working",
  DROPSET: "Drop set",
};

export const PR_TYPE_LABELS: Record<PersonalRecordType, string> = {
  MAX_WEIGHT: "Heaviest Weight",
  MAX_E1RM: "Estimated 1RM",
  MAX_REPS: "Most Reps",
  MAX_SESSION_VOLUME: "Session Volume",
};
