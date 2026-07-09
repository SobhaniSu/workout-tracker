"use server";

import { z } from "zod";
import {
  addTemplateExercise,
  addTemplateSet,
  createTemplate,
  deleteTemplate,
  duplicateTemplate,
  moveTemplateEntry,
  moveTemplateSet,
  removeTemplateEntry,
  removeTemplateSet,
  renameTemplate,
  saveWorkoutAsTemplate,
  setTemplateArchived,
  updateTemplateFromWorkout,
  updateTemplateSet,
} from "@/server/services/templates";
import type { ActionResult } from "@/types/workout";

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    console.error("[template-action]", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Something went wrong.",
    };
  }
}

const idSchema = z.string().min(1).max(64);
const nameSchema = z.string().trim().min(1).max(80);
const directionSchema = z.union([z.literal(-1), z.literal(1)]);

export async function createTemplateAction(input: { name: string }) {
  return run(async () => ({ id: await createTemplate(nameSchema.parse(input.name)) }));
}

export async function renameTemplateAction(input: { templateId: string; name: string }) {
  return run(() => renameTemplate(idSchema.parse(input.templateId), nameSchema.parse(input.name)));
}

export async function setTemplateArchivedAction(input: {
  templateId: string;
  archived: boolean;
}) {
  return run(() =>
    setTemplateArchived(idSchema.parse(input.templateId), z.boolean().parse(input.archived)),
  );
}

export async function deleteTemplateAction(input: { templateId: string }) {
  return run(() => deleteTemplate(idSchema.parse(input.templateId)));
}

export async function duplicateTemplateAction(input: { templateId: string }) {
  return run(async () => ({ id: await duplicateTemplate(idSchema.parse(input.templateId)) }));
}

export async function addTemplateExerciseAction(input: {
  templateId: string;
  exerciseId: string;
}) {
  return run(() =>
    addTemplateExercise(idSchema.parse(input.templateId), idSchema.parse(input.exerciseId)),
  );
}

export async function removeTemplateEntryAction(input: { entryId: string }) {
  return run(() => removeTemplateEntry(idSchema.parse(input.entryId)));
}

export async function moveTemplateEntryAction(input: {
  entryId: string;
  direction: -1 | 1;
}) {
  return run(() =>
    moveTemplateEntry(idSchema.parse(input.entryId), directionSchema.parse(input.direction)),
  );
}

export async function addTemplateSetAction(input: { entryId: string }) {
  return run(() => addTemplateSet(idSchema.parse(input.entryId)));
}

const templateSetValues = z.object({
  setId: idSchema,
  type: z.enum(["WARMUP", "WORKING", "DROPSET"]).optional(),
  targetReps: z.number().int().min(1).max(200).optional(),
  targetWeightKg: z.number().min(0).max(1000).nullable().optional(),
});

export async function updateTemplateSetAction(
  input: z.infer<typeof templateSetValues>,
) {
  return run(async () => {
    const { setId, ...values } = templateSetValues.parse(input);
    await updateTemplateSet(setId, values);
  });
}

export async function removeTemplateSetAction(input: { setId: string }) {
  return run(() => removeTemplateSet(idSchema.parse(input.setId)));
}

export async function moveTemplateSetAction(input: {
  setId: string;
  direction: -1 | 1;
}) {
  return run(() =>
    moveTemplateSet(idSchema.parse(input.setId), directionSchema.parse(input.direction)),
  );
}

export async function saveWorkoutAsTemplateAction(input: {
  workoutId: string;
  name?: string;
}) {
  return run(async () => ({
    id: await saveWorkoutAsTemplate(
      idSchema.parse(input.workoutId),
      input.name ? nameSchema.parse(input.name) : undefined,
    ),
  }));
}

export async function updateTemplateFromWorkoutAction(input: {
  templateId: string;
  workoutId: string;
}) {
  return run(() =>
    updateTemplateFromWorkout(
      idSchema.parse(input.templateId),
      idSchema.parse(input.workoutId),
    ),
  );
}
