// Template lifecycle. Templates own structure and rep schemes; loads default
// to "Auto" (targetWeightKg null) so the recommendation engine drives them.
// Saving from a workout captures actual reps but deliberately leaves weights
// on Auto — a template shouldn't freeze progression.
import { prisma } from "@/lib/prisma";
import type {
  TemplateDetailDTO,
  TemplateEntryDTO,
  TemplateListItemDTO,
  TemplateSetDTO,
} from "@/types/templates";
import type { Prisma, SetType } from "@prisma/client";
import { getOwnerUser } from "./user";

const DEFAULT_TARGET_REPS = 8;

const templateInclude = {
  exercises: {
    orderBy: { order: "asc" },
    include: {
      exercise: { select: { id: true, name: true, equipment: true } },
      sets: { orderBy: { order: "asc" } },
    },
  },
} satisfies Prisma.TemplateInclude;

type TemplateWithEntries = Prisma.TemplateGetPayload<{
  include: typeof templateInclude;
}>;

function toSetDTO(
  set: TemplateWithEntries["exercises"][number]["sets"][number],
): TemplateSetDTO {
  return {
    id: set.id,
    order: set.order,
    type: set.type,
    targetReps: set.targetReps ?? DEFAULT_TARGET_REPS,
    targetWeightKg: set.targetWeightKg,
  };
}

function toEntryDTO(
  entry: TemplateWithEntries["exercises"][number],
): TemplateEntryDTO {
  return {
    id: entry.id,
    order: entry.order,
    supersetGroup: entry.supersetGroup,
    notes: entry.notes,
    exercise: entry.exercise,
    sets: entry.sets.map(toSetDTO),
  };
}

function toDetailDTO(template: TemplateWithEntries): TemplateDetailDTO {
  return {
    id: template.id,
    name: template.name,
    notes: template.notes,
    archived: template.archivedAt !== null,
    entries: template.exercises.map(toEntryDTO),
  };
}

async function requireTemplate(templateId: string, userId: string) {
  const template = await prisma.template.findFirst({
    where: { id: templateId, userId, deletedAt: null },
  });
  if (!template) throw new Error("Template not found.");
  return template;
}

async function requireTemplateEntry(entryId: string, userId: string) {
  const entry = await prisma.templateExercise.findFirst({
    where: { id: entryId, template: { userId, deletedAt: null } },
    include: { sets: { orderBy: { order: "asc" } } },
  });
  if (!entry) throw new Error("Template exercise not found.");
  return entry;
}

// ── Reads ─────────────────────────────────────────────────────────────

export async function getTemplates(): Promise<{
  active: TemplateListItemDTO[];
  archived: TemplateListItemDTO[];
}> {
  const user = await getOwnerUser();
  const templates = await prisma.template.findMany({
    where: { userId: user.id, deletedAt: null },
    orderBy: { updatedAt: "desc" },
    include: templateInclude,
  });
  const toItem = (template: TemplateWithEntries): TemplateListItemDTO => ({
    id: template.id,
    name: template.name,
    archived: template.archivedAt !== null,
    exerciseCount: template.exercises.length,
    setCount: template.exercises.reduce((sum, e) => sum + e.sets.length, 0),
    exerciseNames: template.exercises.map((e) => e.exercise.name),
    updatedAt: template.updatedAt.toISOString(),
  });
  return {
    active: templates.filter((t) => t.archivedAt === null).map(toItem),
    archived: templates.filter((t) => t.archivedAt !== null).map(toItem),
  };
}

export async function getTemplateDetail(
  templateId: string,
): Promise<TemplateDetailDTO | null> {
  const user = await getOwnerUser();
  const template = await prisma.template.findFirst({
    where: { id: templateId, userId: user.id, deletedAt: null },
    include: templateInclude,
  });
  return template ? toDetailDTO(template) : null;
}

// ── Template lifecycle ────────────────────────────────────────────────

export async function createTemplate(name: string): Promise<string> {
  const user = await getOwnerUser();
  const template = await prisma.template.create({
    data: { userId: user.id, name },
  });
  return template.id;
}

export async function renameTemplate(templateId: string, name: string) {
  const user = await getOwnerUser();
  await requireTemplate(templateId, user.id);
  await prisma.template.update({ where: { id: templateId }, data: { name } });
}

export async function setTemplateArchived(templateId: string, archived: boolean) {
  const user = await getOwnerUser();
  await requireTemplate(templateId, user.id);
  await prisma.template.update({
    where: { id: templateId },
    data: { archivedAt: archived ? new Date() : null },
  });
}

export async function deleteTemplate(templateId: string) {
  const user = await getOwnerUser();
  await requireTemplate(templateId, user.id);
  await prisma.template.update({
    where: { id: templateId },
    data: { deletedAt: new Date() },
  });
}

export async function duplicateTemplate(templateId: string): Promise<string> {
  const user = await getOwnerUser();
  await requireTemplate(templateId, user.id);
  const source = await prisma.template.findUniqueOrThrow({
    where: { id: templateId },
    include: templateInclude,
  });
  const copy = await prisma.template.create({
    data: {
      userId: user.id,
      name: `${source.name} copy`,
      notes: source.notes,
      exercises: {
        create: source.exercises.map((entry) => ({
          exerciseId: entry.exercise.id,
          order: entry.order,
          supersetGroup: entry.supersetGroup,
          notes: entry.notes,
          sets: {
            create: entry.sets.map((set) => ({
              order: set.order,
              type: set.type,
              targetReps: set.targetReps,
              targetWeightKg: set.targetWeightKg,
            })),
          },
        })),
      },
    },
  });
  return copy.id;
}

// ── Structure editing ─────────────────────────────────────────────────

export async function addTemplateExercise(
  templateId: string,
  exerciseId: string,
): Promise<TemplateEntryDTO> {
  const user = await getOwnerUser();
  await requireTemplate(templateId, user.id);
  const exercise = await prisma.exercise.findFirst({
    where: { id: exerciseId, deletedAt: null },
  });
  if (!exercise) throw new Error("Exercise not found.");
  const maxOrder = await prisma.templateExercise.aggregate({
    where: { templateId },
    _max: { order: true },
  });
  const entry = await prisma.templateExercise.create({
    data: {
      templateId,
      exerciseId,
      order: (maxOrder._max.order ?? -1) + 1,
      sets: {
        create: [0, 1, 2].map((order) => ({
          order,
          type: "WORKING" as SetType,
          targetReps: DEFAULT_TARGET_REPS,
          targetWeightKg: null,
        })),
      },
    },
    include: {
      exercise: { select: { id: true, name: true, equipment: true } },
      sets: { orderBy: { order: "asc" } },
    },
  });
  await prisma.template.update({ where: { id: templateId }, data: {} }); // bump updatedAt
  return toEntryDTO(entry);
}

export async function removeTemplateEntry(entryId: string) {
  const user = await getOwnerUser();
  const entry = await requireTemplateEntry(entryId, user.id);
  await prisma.templateExercise.delete({ where: { id: entry.id } });
}

export async function moveTemplateEntry(entryId: string, direction: -1 | 1) {
  const user = await getOwnerUser();
  const entry = await requireTemplateEntry(entryId, user.id);
  const siblings = await prisma.templateExercise.findMany({
    where: { templateId: entry.templateId },
    orderBy: { order: "asc" },
  });
  const index = siblings.findIndex((s) => s.id === entry.id);
  const neighbor = siblings[index + direction];
  if (!neighbor) return;
  await prisma.$transaction([
    prisma.templateExercise.update({
      where: { id: entry.id },
      data: { order: neighbor.order },
    }),
    prisma.templateExercise.update({
      where: { id: neighbor.id },
      data: { order: entry.order },
    }),
  ]);
}

export async function addTemplateSet(entryId: string): Promise<TemplateSetDTO> {
  const user = await getOwnerUser();
  const entry = await requireTemplateEntry(entryId, user.id);
  const last = entry.sets[entry.sets.length - 1];
  const set = await prisma.templateSet.create({
    data: {
      templateExerciseId: entry.id,
      order: (last?.order ?? -1) + 1,
      type: last?.type ?? "WORKING",
      targetReps: last?.targetReps ?? DEFAULT_TARGET_REPS,
      targetWeightKg: last?.targetWeightKg ?? null,
    },
  });
  return toSetDTO(set);
}

export async function updateTemplateSet(
  setId: string,
  values: { type?: SetType; targetReps?: number; targetWeightKg?: number | null },
) {
  const user = await getOwnerUser();
  const set = await prisma.templateSet.findFirst({
    where: {
      id: setId,
      templateExercise: { template: { userId: user.id, deletedAt: null } },
    },
  });
  if (!set) throw new Error("Template set not found.");
  await prisma.templateSet.update({ where: { id: setId }, data: values });
}

export async function removeTemplateSet(setId: string) {
  const user = await getOwnerUser();
  const set = await prisma.templateSet.findFirst({
    where: {
      id: setId,
      templateExercise: { template: { userId: user.id, deletedAt: null } },
    },
  });
  if (!set) throw new Error("Template set not found.");
  await prisma.templateSet.delete({ where: { id: setId } });
}

export async function moveTemplateSet(setId: string, direction: -1 | 1) {
  const user = await getOwnerUser();
  const set = await prisma.templateSet.findFirst({
    where: {
      id: setId,
      templateExercise: { template: { userId: user.id, deletedAt: null } },
    },
  });
  if (!set) throw new Error("Template set not found.");
  const siblings = await prisma.templateSet.findMany({
    where: { templateExerciseId: set.templateExerciseId },
    orderBy: { order: "asc" },
  });
  const index = siblings.findIndex((s) => s.id === set.id);
  const neighbor = siblings[index + direction];
  if (!neighbor) return;
  await prisma.$transaction([
    prisma.templateSet.update({ where: { id: set.id }, data: { order: neighbor.order } }),
    prisma.templateSet.update({ where: { id: neighbor.id }, data: { order: set.order } }),
  ]);
}

// ── Workout ⇄ template ────────────────────────────────────────────────

function workoutToTemplateEntries(
  workout: Prisma.WorkoutGetPayload<{
    include: {
      exercises: { include: { sets: true } };
    };
  }>,
) {
  return workout.exercises
    .sort((a, b) => a.order - b.order)
    .map((entry, order) => ({
      exerciseId: entry.exerciseId,
      order,
      supersetGroup: entry.supersetGroup,
      notes: entry.notes,
      sets: {
        create: entry.sets
          .sort((a, b) => a.order - b.order)
          .map((set, setOrder) => ({
            order: setOrder,
            type: set.type,
            targetReps: set.reps,
            targetWeightKg: null, // loads stay engine-driven
          })),
      },
    }));
}

export async function saveWorkoutAsTemplate(
  workoutId: string,
  name?: string,
): Promise<string> {
  const user = await getOwnerUser();
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId, userId: user.id, deletedAt: null },
    include: { exercises: { include: { sets: true } } },
  });
  if (!workout) throw new Error("Workout not found.");
  if (workout.exercises.length === 0) throw new Error("Workout has no exercises.");
  const template = await prisma.template.create({
    data: {
      userId: user.id,
      name: name?.trim() || workout.name,
      exercises: { create: workoutToTemplateEntries(workout) },
    },
  });
  return template.id;
}

/** Replace a template's structure with a workout's — an explicit sync. */
export async function updateTemplateFromWorkout(
  templateId: string,
  workoutId: string,
) {
  const user = await getOwnerUser();
  await requireTemplate(templateId, user.id);
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId, userId: user.id, deletedAt: null },
    include: { exercises: { include: { sets: true } } },
  });
  if (!workout) throw new Error("Workout not found.");
  await prisma.$transaction([
    prisma.templateExercise.deleteMany({ where: { templateId } }),
    prisma.template.update({
      where: { id: templateId },
      data: { exercises: { create: workoutToTemplateEntries(workout) } },
    }),
  ]);
}
