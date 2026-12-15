"use server";

import { z } from "zod";
import { IMPORT_LIMITS } from "@/lib/import/limits";
import {
  commitImport,
  prepareImport,
  undoImportBatch,
  type CommitWorkout,
} from "@/server/services/import";
import { getUserTimeZone } from "@/server/timezone";
import type { ActionResult } from "@/types/workout";

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    console.error("[import-action]", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Something went wrong.",
    };
  }
}

export async function prepareImportAction(input: { text: string }) {
  return run(async () =>
    prepareImport(z.string().min(1).max(2_000_000).parse(input.text), await getUserTimeZone()),
  );
}

const commitSchema = z.object({
  workouts: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        name: z.string().trim().min(1).max(80),
        location: z.string().trim().max(80).nullable().optional(),
        durationMin: z.number().int().min(1).max(600).nullable().optional(),
        force: z.boolean(),
        exercises: z
          .array(
            z.object({
              resolution: z.discriminatedUnion("kind", [
                z.object({ kind: z.literal("existing"), exerciseId: z.string().min(1) }),
                z.object({ kind: z.literal("create"), name: z.string().trim().min(1).max(80) }),
                z.object({ kind: z.literal("skip") }),
              ]),
              notes: z.string().trim().max(200).nullable().optional(),
              sets: z
                .array(
                  z.object({
                    type: z.enum(["WORKING", "WARMUP"]),
                    weightKg: z.number().min(0).max(IMPORT_LIMITS.maxWeightKg).nullable(),
                    reps: z.number().int().min(IMPORT_LIMITS.minReps).max(IMPORT_LIMITS.maxReps),
                  }),
                )
                .max(100),
            }),
          )
          .max(50),
      }),
    )
    .min(1)
    .max(3000),
  learnAliases: z
    .array(
      z.object({
        alias: z.string().trim().min(1).max(80),
        exerciseId: z.string().min(1).max(64),
      }),
    )
    .max(500)
    .default([]),
});

export async function commitImportAction(input: {
  workouts: CommitWorkout[];
  learnAliases?: { alias: string; exerciseId: string }[];
}) {
  return run(async () => {
    const result = commitSchema.safeParse(input);
    if (!result.success) throw new Error(describeCommitIssue(input, result.error));
    const parsed = result.data;
    return commitImport(
      parsed.workouts as CommitWorkout[],
      await getUserTimeZone(),
      parsed.learnAliases,
    );
  });
}

/** A readable "where and what" for the first invalid value; nothing is saved. */
function describeCommitIssue(
  input: { workouts: CommitWorkout[] },
  error: z.ZodError,
): string {
  const issue = error.issues[0];
  const [section, w, , e, , s, field] = issue?.path ?? [];
  if (section === "workouts" && typeof w === "number") {
    const workout = input.workouts[w];
    const where = [
      workout?.date ? `workout ${workout.date}` : `workout ${w + 1}`,
      typeof e === "number" ? `exercise ${e + 1}` : null,
      typeof s === "number" ? `set ${s + 1}` : null,
      typeof field === "string" ? field : null,
    ]
      .filter(Boolean)
      .join(", ");
    return `Nothing was imported: ${where}: ${issue.message}.`;
  }
  return `Nothing was imported: ${issue?.message ?? "invalid import data"}.`;
}

export async function undoImportBatchAction(input: { batchId: string }) {
  return run(async () => ({
    removed: await undoImportBatch(
      z.string().min(1).max(100).parse(input.batchId),
    ),
  }));
}
