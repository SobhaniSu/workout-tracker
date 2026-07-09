// Development sample data: ~16 weeks of Push/Pull/Legs history so analytics
// have something real to show. Additive and reversible — every workout is
// tagged with importBatchId "sample-data"; `npm run db:sample:remove` (or the
// Undo button on the Import page) deletes exactly those and replays PR
// history. Deterministic (seeded RNG) so reruns are stable.
//
// Deliberate stories in the data: Back Squat improves steadily (improvement
// insight), Bench Press plateaus after week 10, week 12 is skipped entirely
// (consistency), and the final legs session is ~2 weeks old (neglect).
import { PrismaClient } from "@prisma/client";
import { computePrHistory, type Session } from "../src/lib/pr-engine";
import { roundToIncrement } from "../src/lib/formulas";

const prisma = new PrismaClient();
const BATCH_ID = "sample-data";
const WEEKS = 16;
const DAY_MS = 24 * 60 * 60 * 1000;

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20260708);

type Movement = {
  name: string;
  sets: number;
  reps: number;
  warmup?: boolean;
  /** Weight for a given week; null = bodyweight. */
  weight: (week: number) => number | null;
};

const prog =
  (base: number, perTwoWeeks: number, plateauFromWeek?: number) =>
  (week: number) => {
    const effective =
      plateauFromWeek !== undefined ? Math.min(week, plateauFromWeek) : week;
    const wobble = rand() < 0.15 ? -2.5 : 0;
    return Math.max(
      2.5,
      roundToIncrement(base + Math.floor(effective / 2) * perTwoWeeks + wobble),
    );
  };

const DAYS: { name: string; offset: number; movements: Movement[] }[] = [
  {
    name: "Push",
    offset: 0,
    movements: [
      { name: "Barbell Bench Press", sets: 3, reps: 8, warmup: true, weight: prog(60, 2.5, 10) },
      { name: "Incline Dumbbell Press", sets: 3, reps: 10, weight: prog(22.5, 2.5) },
      { name: "Overhead Press", sets: 3, reps: 8, warmup: true, weight: prog(37.5, 2.5, 12) },
      { name: "Triceps Pushdown", sets: 3, reps: 12, weight: prog(25, 2.5) },
      { name: "Lateral Raise", sets: 3, reps: 14, weight: () => 10 },
    ],
  },
  {
    name: "Pull",
    offset: 2,
    movements: [
      { name: "Barbell Row", sets: 3, reps: 8, warmup: true, weight: prog(60, 2.5) },
      { name: "Lat Pulldown", sets: 3, reps: 10, weight: prog(55, 2.5) },
      { name: "Pull-Up", sets: 3, reps: 6, weight: () => null },
      { name: "Barbell Curl", sets: 3, reps: 10, weight: prog(27.5, 2.5, 11) },
      { name: "Face Pull", sets: 3, reps: 15, weight: () => 25 },
    ],
  },
  {
    name: "Legs",
    offset: 4,
    movements: [
      { name: "Back Squat", sets: 3, reps: 8, warmup: true, weight: prog(80, 2.5) },
      { name: "Romanian Deadlift", sets: 3, reps: 9, weight: prog(70, 2.5) },
      { name: "Leg Press", sets: 3, reps: 10, weight: prog(140, 5) },
      { name: "Leg Curl", sets: 3, reps: 11, weight: prog(40, 2.5) },
      { name: "Standing Calf Raise", sets: 3, reps: 12, weight: prog(60, 2.5) },
    ],
  },
];

function mondayOf(date: Date): Date {
  const monday = new Date(date);
  const day = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - day);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

async function recomputeAll(exerciseIds: string[]) {
  const user = await prisma.user.findFirstOrThrow();
  for (const exerciseId of exerciseIds) {
    const entries = await prisma.workoutExercise.findMany({
      where: {
        exerciseId,
        workout: { userId: user.id, completedAt: { not: null }, deletedAt: null },
      },
      include: {
        sets: { where: { completedAt: { not: null } }, orderBy: { order: "asc" } },
        workout: { select: { id: true, date: true } },
      },
      orderBy: { workout: { date: "asc" } },
    });
    const byWorkout = new Map<string, Session>();
    for (const entry of entries) {
      if (entry.sets.length === 0) continue;
      const sets = entry.sets.map((set) => ({
        setId: set.id,
        type: set.type,
        weightKg: set.weightKg,
        reps: set.reps,
      }));
      const existing = byWorkout.get(entry.workout.id);
      if (existing) existing.sets.push(...sets);
      else {
        byWorkout.set(entry.workout.id, {
          workoutId: entry.workout.id,
          date: entry.workout.date,
          sets,
        });
      }
    }
    const sessions = [...byWorkout.values()].sort(
      (a, b) => a.date.getTime() - b.date.getTime(),
    );
    const records = computePrHistory(sessions);
    await prisma.personalRecord.deleteMany({ where: { userId: user.id, exerciseId } });
    if (records.length > 0) {
      await prisma.personalRecord.createMany({
        data: records.map((record) => ({
          userId: user.id,
          exerciseId,
          type: record.type,
          value: record.value,
          reps: record.reps,
          date: record.date,
          isBaseline: record.isBaseline,
          workoutId: record.workoutId,
          setId: record.setId,
        })),
      });
    }
  }
}

async function affectedExerciseIds(): Promise<string[]> {
  const [withRecords, withSessions] = await Promise.all([
    prisma.personalRecord.findMany({
      select: { exerciseId: true },
      distinct: ["exerciseId"],
    }),
    prisma.workoutExercise.findMany({
      where: { workout: { completedAt: { not: null }, deletedAt: null } },
      select: { exerciseId: true },
      distinct: ["exerciseId"],
    }),
  ]);
  return [
    ...new Set([...withRecords, ...withSessions].map((row) => row.exerciseId)),
  ];
}

async function remove() {
  const result = await prisma.workout.deleteMany({
    where: { importBatchId: BATCH_ID },
  });
  await recomputeAll(await affectedExerciseIds());
  console.log(`Removed ${result.count} sample workouts and replayed PR history.`);
}

async function main() {
  if (process.argv.includes("--remove")) {
    await remove();
    return;
  }

  const user = await prisma.user.findFirstOrThrow();
  const existing = await prisma.workout.count({ where: { importBatchId: BATCH_ID } });
  if (existing > 0) {
    console.log(`Sample data already present (${existing} workouts). Run db:sample:remove first.`);
    return;
  }

  const names = DAYS.flatMap((day) => day.movements.map((m) => m.name));
  const exercises = await prisma.exercise.findMany({
    where: { name: { in: names } },
  });
  const idByName = new Map(exercises.map((e) => [e.name, e.id]));
  const missing = names.filter((name) => !idByName.has(name));
  if (missing.length > 0) {
    throw new Error(`Seed exercises missing: ${missing.join(", ")} — run npm run db:seed`);
  }

  const now = new Date();
  const currentMonday = mondayOf(now);
  let created = 0;

  for (let week = 0; week < WEEKS; week++) {
    if (week === WEEKS - 4) continue; // a fully skipped week (holiday)
    const weekStart = currentMonday.getTime() - (WEEKS - 1 - week) * 7 * DAY_MS;
    for (const day of DAYS) {
      const start = new Date(weekStart + day.offset * DAY_MS);
      start.setHours(17, 30, 0, 0);
      if (start.getTime() > now.getTime() - DAY_MS) continue; // keep today free
      if (week === 6 && day.name === "Legs") continue; // one missed legs day

      const durationMin = 48 + Math.floor(rand() * 25);
      const completedAt = new Date(start.getTime() + durationMin * 60 * 1000);
      let setClock = start.getTime();

      await prisma.workout.create({
        data: {
          userId: user.id,
          name: day.name,
          date: start,
          importBatchId: BATCH_ID,
          durationMin,
          completedAt,
          exercises: {
            create: day.movements.map((movement, order) => {
              const weight = movement.weight(week);
              const sets: {
                order: number;
                type: "WARMUP" | "WORKING";
                weightKg: number | null;
                reps: number;
                completedAt: Date;
              }[] = [];
              let order2 = 0;
              if (movement.warmup && weight !== null) {
                setClock += 3 * 60 * 1000;
                sets.push({
                  order: order2++,
                  type: "WARMUP",
                  weightKg: roundToIncrement(weight * 0.5),
                  reps: 12,
                  completedAt: new Date(setClock),
                });
              }
              for (let i = 0; i < movement.sets; i++) {
                setClock += 3 * 60 * 1000;
                const jitter = rand() < 0.3 ? -1 : rand() < 0.15 ? 1 : 0;
                const bodyweightProgress =
                  weight === null ? Math.floor(week / 4) : 0;
                sets.push({
                  order: order2++,
                  type: "WORKING",
                  weightKg: weight,
                  reps: Math.max(4, movement.reps + jitter + bodyweightProgress),
                  completedAt: new Date(setClock),
                });
              }
              return {
                exerciseId: idByName.get(movement.name)!,
                order,
                sets: { create: sets },
              };
            }),
          },
        },
      });
      created += 1;
    }
  }

  await recomputeAll(await affectedExerciseIds());
  console.log(`Created ${created} sample workouts across ${WEEKS} weeks and replayed PR history.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
