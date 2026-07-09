// Idempotent seed: creates the owner user and a curated exercise library.
// Safe to re-run — existing exercises (matched by unique name) are left as-is,
// so user edits to instructions/notes survive reseeding.
import {
  PrismaClient,
  type EquipmentType,
  type ExerciseCategory,
  type MuscleGroup,
} from "@prisma/client";

const prisma = new PrismaClient();

type SeedExercise = {
  name: string;
  category: ExerciseCategory;
  equipment: EquipmentType | null;
  primary: MuscleGroup[];
  secondary: MuscleGroup[];
  aliases: string[];
};

function ex(
  name: string,
  equipment: EquipmentType | null,
  primary: MuscleGroup[],
  secondary: MuscleGroup[] = [],
  aliases: string[] = [],
  category: ExerciseCategory = "STRENGTH",
): SeedExercise {
  return { name, category, equipment, primary, secondary, aliases };
}

const EXERCISES: SeedExercise[] = [
  // ── Chest ──────────────────────────────────────────────────────────
  ex("Barbell Bench Press", "BARBELL", ["CHEST"], ["TRICEPS", "FRONT_DELTS"], ["Bench Press", "Flat Bench Press", "Flat Barbell Bench Press"]),
  ex("Incline Barbell Bench Press", "BARBELL", ["UPPER_CHEST"], ["TRICEPS", "FRONT_DELTS"], ["Incline Bench Press", "Incline Bench"]),
  ex("Dumbbell Bench Press", "DUMBBELL", ["CHEST"], ["TRICEPS", "FRONT_DELTS"], ["Flat Dumbbell Press", "DB Bench Press"]),
  ex("Incline Dumbbell Press", "DUMBBELL", ["UPPER_CHEST"], ["TRICEPS", "FRONT_DELTS"], ["Incline DB Press", "Incline Dumbbell Bench Press"]),
  ex("Machine Chest Press", "MACHINE", ["CHEST"], ["TRICEPS", "FRONT_DELTS"], ["Chest Press"]),
  ex("Cable Fly", "CABLE", ["CHEST"], [], ["Cable Crossover", "Cable Chest Fly"]),
  ex("Pec Deck", "MACHINE", ["CHEST"], [], ["Machine Fly", "Butterfly"]),
  ex("Push-Up", "BODYWEIGHT", ["CHEST"], ["TRICEPS", "FRONT_DELTS", "ABS"], ["Pushup", "Push Up"]),
  ex("Dip", "BODYWEIGHT", ["CHEST", "TRICEPS"], ["FRONT_DELTS"], ["Chest Dip", "Dips"]),

  // ── Back ───────────────────────────────────────────────────────────
  ex("Deadlift", "BARBELL", ["LOWER_BACK", "GLUTES", "HAMSTRINGS"], ["TRAPS", "LATS", "QUADS", "FOREARMS"], ["Conventional Deadlift"]),
  ex("Pull-Up", "BODYWEIGHT", ["LATS"], ["BICEPS", "REAR_DELTS", "FOREARMS"], ["Pullup", "Pull Up"]),
  ex("Chin-Up", "BODYWEIGHT", ["LATS", "BICEPS"], ["FOREARMS"], ["Chinup", "Chin Up"]),
  ex("Lat Pulldown", "CABLE", ["LATS"], ["BICEPS", "REAR_DELTS"], ["Pulldown", "Cable Pulldown"]),
  ex("Barbell Row", "BARBELL", ["LATS", "TRAPS"], ["BICEPS", "REAR_DELTS", "LOWER_BACK"], ["Bent-Over Row", "Bent Over Barbell Row", "BB Row"]),
  ex("Dumbbell Row", "DUMBBELL", ["LATS"], ["BICEPS", "REAR_DELTS", "TRAPS"], ["One-Arm Dumbbell Row", "Single-Arm Row", "DB Row"]),
  ex("Seated Cable Row", "CABLE", ["LATS", "TRAPS"], ["BICEPS", "REAR_DELTS"], ["Cable Row", "Low Row"]),
  ex("T-Bar Row", "BARBELL", ["LATS", "TRAPS"], ["BICEPS", "REAR_DELTS"]),
  ex("Face Pull", "CABLE", ["REAR_DELTS", "TRAPS"], [], ["Cable Face Pull"]),
  ex("Barbell Shrug", "BARBELL", ["TRAPS"], ["FOREARMS"], ["Shrug", "Shrugs"]),
  ex("Back Extension", "BODYWEIGHT", ["LOWER_BACK", "GLUTES"], ["HAMSTRINGS"], ["Hyperextension", "45-Degree Back Extension"]),

  // ── Shoulders ──────────────────────────────────────────────────────
  ex("Overhead Press", "BARBELL", ["FRONT_DELTS", "SIDE_DELTS"], ["TRICEPS", "TRAPS"], ["OHP", "Military Press", "Barbell Shoulder Press", "Standing Press"]),
  ex("Seated Dumbbell Shoulder Press", "DUMBBELL", ["FRONT_DELTS", "SIDE_DELTS"], ["TRICEPS"], ["Dumbbell Shoulder Press", "DB Shoulder Press", "Dumbbell Overhead Press"]),
  ex("Arnold Press", "DUMBBELL", ["FRONT_DELTS", "SIDE_DELTS"], ["TRICEPS"]),
  ex("Lateral Raise", "DUMBBELL", ["SIDE_DELTS"], [], ["Side Raise", "Dumbbell Lateral Raise", "Side Lateral Raise"]),
  ex("Cable Lateral Raise", "CABLE", ["SIDE_DELTS"]),
  ex("Rear Delt Fly", "DUMBBELL", ["REAR_DELTS"], ["TRAPS"], ["Reverse Fly", "Bent-Over Lateral Raise"]),
  ex("Front Raise", "DUMBBELL", ["FRONT_DELTS"], [], ["Dumbbell Front Raise"]),

  // ── Arms ───────────────────────────────────────────────────────────
  ex("Barbell Curl", "BARBELL", ["BICEPS"], ["FOREARMS"], ["BB Curl", "Standing Barbell Curl"]),
  ex("Dumbbell Curl", "DUMBBELL", ["BICEPS"], ["FOREARMS"], ["Bicep Curl", "Biceps Curl", "DB Curl"]),
  ex("Hammer Curl", "DUMBBELL", ["BICEPS", "FOREARMS"], [], ["DB Hammer Curl"]),
  ex("Incline Dumbbell Curl", "DUMBBELL", ["BICEPS"], [], ["Incline Curl"]),
  ex("Preacher Curl", "BARBELL", ["BICEPS"], [], ["EZ-Bar Preacher Curl"]),
  ex("Cable Curl", "CABLE", ["BICEPS"], [], ["Cable Bicep Curl"]),
  ex("Triceps Pushdown", "CABLE", ["TRICEPS"], [], ["Cable Pushdown", "Rope Pushdown", "Tricep Pushdown"]),
  ex("Skull Crusher", "BARBELL", ["TRICEPS"], [], ["Lying Triceps Extension", "French Press"]),
  ex("Overhead Triceps Extension", "DUMBBELL", ["TRICEPS"], [], ["Overhead Dumbbell Triceps Extension"]),
  ex("Close-Grip Bench Press", "BARBELL", ["TRICEPS"], ["CHEST", "FRONT_DELTS"], ["Close Grip Bench", "CGBP"]),
  ex("Reverse Curl", "BARBELL", ["FOREARMS", "BICEPS"], [], ["Reverse Barbell Curl"]),
  ex("Wrist Curl", "DUMBBELL", ["FOREARMS"]),

  // ── Legs ───────────────────────────────────────────────────────────
  ex("Back Squat", "BARBELL", ["QUADS", "GLUTES"], ["HAMSTRINGS", "LOWER_BACK", "ADDUCTORS", "ABS"], ["Squat", "Barbell Squat", "Barbell Back Squat"]),
  ex("Front Squat", "BARBELL", ["QUADS"], ["GLUTES", "ABS"], ["Barbell Front Squat"]),
  ex("Goblet Squat", "DUMBBELL", ["QUADS", "GLUTES"]),
  ex("Hack Squat", "MACHINE", ["QUADS"], ["GLUTES"], ["Machine Hack Squat"]),
  ex("Leg Press", "MACHINE", ["QUADS", "GLUTES"], ["HAMSTRINGS", "ADDUCTORS"], ["Machine Leg Press"]),
  ex("Romanian Deadlift", "BARBELL", ["HAMSTRINGS", "GLUTES"], ["LOWER_BACK", "FOREARMS"], ["RDL", "Stiff-Leg Deadlift"]),
  ex("Sumo Deadlift", "BARBELL", ["GLUTES", "QUADS", "ADDUCTORS"], ["HAMSTRINGS", "LOWER_BACK", "TRAPS"]),
  ex("Bulgarian Split Squat", "DUMBBELL", ["QUADS", "GLUTES"], ["HAMSTRINGS", "ADDUCTORS"], ["Split Squat", "Rear-Foot-Elevated Split Squat"]),
  ex("Lunge", "DUMBBELL", ["QUADS", "GLUTES"], ["HAMSTRINGS"], ["Walking Lunge", "Dumbbell Lunge"]),
  ex("Hip Thrust", "BARBELL", ["GLUTES"], ["HAMSTRINGS", "QUADS"], ["Barbell Hip Thrust"]),
  ex("Leg Extension", "MACHINE", ["QUADS"], [], ["Machine Leg Extension"]),
  ex("Leg Curl", "MACHINE", ["HAMSTRINGS"], [], ["Lying Leg Curl", "Seated Leg Curl", "Hamstring Curl"]),
  ex("Hip Adduction", "MACHINE", ["ADDUCTORS"], [], ["Adductor Machine"]),
  ex("Standing Calf Raise", "MACHINE", ["CALVES"], [], ["Calf Raise", "Calf Raises"]),
  ex("Seated Calf Raise", "MACHINE", ["CALVES"]),

  // ── Core ───────────────────────────────────────────────────────────
  ex("Plank", "BODYWEIGHT", ["ABS"], ["OBLIQUES", "LOWER_BACK"]),
  ex("Crunch", "BODYWEIGHT", ["ABS"], [], ["Crunches"]),
  ex("Cable Crunch", "CABLE", ["ABS"], [], ["Kneeling Cable Crunch"]),
  ex("Hanging Leg Raise", "BODYWEIGHT", ["ABS"], ["OBLIQUES", "FOREARMS"], ["Leg Raise", "Leg Raises", "Hanging Knee Raise"]),
  ex("Russian Twist", "BODYWEIGHT", ["OBLIQUES", "ABS"]),
  ex("Ab Wheel Rollout", "OTHER", ["ABS"], ["OBLIQUES", "LATS"], ["Ab Rollout", "Ab Wheel"]),

  // ── Cardio ─────────────────────────────────────────────────────────
  // Structured cardio metrics (distance/time) are a documented future
  // extension; these exist so cardio sessions can be named and tracked.
  ex("Running", null, ["QUADS"], ["HAMSTRINGS", "GLUTES", "CALVES"], ["Run", "Treadmill Run", "Jogging"], "CARDIO"),
  ex("Cycling", "MACHINE", ["QUADS"], ["GLUTES", "CALVES"], ["Bike", "Stationary Bike", "Spinning"], "CARDIO"),
  ex("Rowing Machine", "MACHINE", ["LATS", "QUADS"], ["BICEPS", "GLUTES", "LOWER_BACK"], ["Rowing", "Erg"], "CARDIO"),
  ex("Stair Climber", "MACHINE", ["QUADS", "GLUTES"], ["CALVES"], ["StairMaster"], "CARDIO"),
  ex("Incline Treadmill Walk", "MACHINE", ["QUADS", "GLUTES"], ["CALVES"], ["Incline Walk", "Treadmill Walk"], "CARDIO"),
  ex("Jump Rope", "OTHER", ["CALVES"], ["QUADS", "FOREARMS"], ["Skipping"], "CARDIO"),
  ex("Swimming", "BODYWEIGHT", ["LATS"], ["FRONT_DELTS", "TRICEPS"], ["Swim"], "CARDIO"),
];

async function main() {
  const owner =
    (await prisma.user.findFirst()) ??
    (await prisma.user.create({ data: { name: "Suren" } }));

  for (const e of EXERCISES) {
    await prisma.exercise.upsert({
      where: { name: e.name },
      update: {},
      create: {
        name: e.name,
        category: e.category,
        equipment: e.equipment,
        muscles: {
          create: [
            ...e.primary.map((m) => ({ muscle: m, role: "PRIMARY" as const })),
            ...e.secondary.map((m) => ({ muscle: m, role: "SECONDARY" as const })),
          ],
        },
        aliases: {
          create: e.aliases.map((alias) => ({ alias })),
        },
      },
    });
  }

  const [exercises, muscles, aliases] = await Promise.all([
    prisma.exercise.count(),
    prisma.exerciseMuscle.count(),
    prisma.exerciseAlias.count(),
  ]);
  console.log(`Seeded — user: ${owner.name}, exercises: ${exercises}, muscle mappings: ${muscles}, aliases: ${aliases}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
