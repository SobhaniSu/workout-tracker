"use server";

// Thin action layer: Zod-validate input, call the service, return a
// structured result. Client code never sees raw exceptions.
// Note: no revalidatePath here — every data page is force-dynamic, and
// revalidating would re-render /workouts/active mid-action, firing its
// redirect before the client can show the finish summary.
import { z } from "zod";
import { getUserTimeZone } from "@/server/timezone";
import {
  createCustomExercise,
  updateExerciseNotes,
} from "@/server/services/exercises";
import {
  addExerciseToWorkout,
  addSet,
  clearSuperset,
  deleteCompletedWorkout,
  deleteSet,
  discardWorkout,
  finishWorkout,
  logSet,
  removeEntry,
  renameWorkout,
  replaceExerciseInEntry,
  setWorkoutLocation,
  startEmptyWorkout,
  startWorkoutFromTemplate,
  startWorkoutFromWorkout,
  supersetWithNext,
  updateEntryNotes,
  updateSet,
} from "@/server/services/workouts";
import type { ActionResult } from "@/types/workout";

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    console.error("[action]", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Something went wrong.",
    };
  }
}

const idSchema = z.string().min(1).max(64);
const weightSchema = z.number().min(0).max(1000).nullable();
const repsSchema = z.number().int().min(0).max(200);
const rpeSchema = z.number().min(1).max(10).nullable();
const setTypeSchema = z.enum(["WARMUP", "WORKING", "DROPSET"]);

// ── Starting ──────────────────────────────────────────────────────────

const startSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("empty") }),
  z.object({ source: z.literal("template"), id: idSchema }),
  z.object({ source: z.literal("workout"), id: idSchema }),
]);

export async function startWorkoutAction(
  input: z.infer<typeof startSchema>,
): Promise<ActionResult<{ id: string }>> {
  return run(async () => {
    const parsed = startSchema.parse(input);
    const id =
      parsed.source === "empty"
        ? await startEmptyWorkout(await getUserTimeZone())
        : parsed.source === "template"
          ? await startWorkoutFromTemplate(parsed.id)
          : await startWorkoutFromWorkout(parsed.id);
    return { id };
  });
}

// ── Set mutations ─────────────────────────────────────────────────────

const logSetSchema = z.object({
  setId: idSchema,
  weightKg: weightSchema,
  reps: repsSchema,
});

export async function logSetAction(input: z.infer<typeof logSetSchema>) {
  return run(async () => {
    const { setId, ...values } = logSetSchema.parse(input);
    await logSet(setId, values);
  });
}

const updateSetSchema = z.object({
  setId: idSchema,
  weightKg: weightSchema.optional(),
  reps: repsSchema.optional(),
  rpe: rpeSchema.optional(),
  type: setTypeSchema.optional(),
  notes: z.string().max(500).nullable().optional(),
});

export async function updateSetAction(input: z.infer<typeof updateSetSchema>) {
  return run(async () => {
    const { setId, ...values } = updateSetSchema.parse(input);
    await updateSet(setId, values);
  });
}

const addSetSchema = z.object({
  entryId: idSchema,
  type: setTypeSchema,
  weightKg: weightSchema,
  reps: repsSchema,
});

export async function addSetAction(input: z.infer<typeof addSetSchema>) {
  return run(async () => {
    const { entryId, ...values } = addSetSchema.parse(input);
    return addSet(entryId, values);
  });
}

export async function deleteSetAction(input: { setId: string }) {
  return run(async () => {
    await deleteSet(idSchema.parse(input.setId));
  });
}

// ── Entry mutations ───────────────────────────────────────────────────

const addExerciseSchema = z.object({ workoutId: idSchema, exerciseId: idSchema });

export async function addExerciseAction(
  input: z.infer<typeof addExerciseSchema>,
) {
  return run(async () => {
    const parsed = addExerciseSchema.parse(input);
    return addExerciseToWorkout(parsed.workoutId, parsed.exerciseId);
  });
}

const replaceExerciseSchema = z.object({ entryId: idSchema, exerciseId: idSchema });

export async function replaceExerciseAction(
  input: z.infer<typeof replaceExerciseSchema>,
) {
  return run(async () => {
    const parsed = replaceExerciseSchema.parse(input);
    return replaceExerciseInEntry(parsed.entryId, parsed.exerciseId);
  });
}

export async function removeExerciseAction(input: { entryId: string }) {
  return run(async () => {
    await removeEntry(idSchema.parse(input.entryId));
  });
}

const entryNotesSchema = z.object({
  entryId: idSchema,
  notes: z.string().max(1000).nullable(),
});

export async function updateEntryNotesAction(
  input: z.infer<typeof entryNotesSchema>,
) {
  return run(async () => {
    const parsed = entryNotesSchema.parse(input);
    await updateEntryNotes(parsed.entryId, parsed.notes);
  });
}

export async function supersetWithNextAction(input: { entryId: string }) {
  return run(async () => {
    return { group: await supersetWithNext(idSchema.parse(input.entryId)) };
  });
}

export async function clearSupersetAction(input: { entryId: string }) {
  return run(async () => {
    await clearSuperset(idSchema.parse(input.entryId));
  });
}

// ── Workout meta ──────────────────────────────────────────────────────

const renameSchema = z.object({ workoutId: idSchema, name: z.string().trim().min(1).max(80) });

export async function renameWorkoutAction(input: z.infer<typeof renameSchema>) {
  return run(async () => {
    const parsed = renameSchema.parse(input);
    await renameWorkout(parsed.workoutId, parsed.name);
  });
}

const locationSchema = z.object({
  workoutId: idSchema,
  // Empty clears the location.
  location: z
    .string()
    .trim()
    .max(80)
    .transform((value) => value || null),
});

export async function setWorkoutLocationAction(input: z.input<typeof locationSchema>) {
  return run(async () => {
    const parsed = locationSchema.parse(input);
    await setWorkoutLocation(parsed.workoutId, parsed.location);
  });
}

export async function discardWorkoutAction(input: { workoutId: string }) {
  return run(async () => {
    await discardWorkout(idSchema.parse(input.workoutId));
  });
}

export async function finishWorkoutAction(input: { workoutId: string }) {
  return run(async () => {
    return finishWorkout(idSchema.parse(input.workoutId));
  });
}

export async function deleteWorkoutAction(input: { workoutId: string }) {
  return run(async () => {
    await deleteCompletedWorkout(idSchema.parse(input.workoutId));
  });
}

// ── Exercises ─────────────────────────────────────────────────────────

export async function createExerciseAction(input: { name: string }) {
  return run(async () => {
    return createCustomExercise(z.string().min(1).max(80).parse(input.name));
  });
}

const exerciseNotesSchema = z.object({
  exerciseId: idSchema,
  notes: z.string().max(2000).nullable(),
});

export async function updateExerciseNotesAction(
  input: z.infer<typeof exerciseNotesSchema>,
) {
  return run(async () => {
    const parsed = exerciseNotesSchema.parse(input);
    await updateExerciseNotes(parsed.exerciseId, parsed.notes);
  });
}
