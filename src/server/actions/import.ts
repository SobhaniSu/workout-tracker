"use server";

import { z } from "zod";
import {
  commitImport,
  prepareImport,
  undoImportBatch,
  type CommitWorkout,
} from "@/server/services/import";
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
  return run(() =>
    prepareImport(z.string().min(1).max(2_000_000).parse(input.text)),
  );
}

const commitSchema = z.object({
  workouts: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        name: z.string().trim().min(1).max(80),
        force: z.boolean(),
        exercises: z
          .array(
            z.object({
              resolution: z.discriminatedUnion("kind", [
                z.object({ kind: z.literal("existing"), exerciseId: z.string().min(1) }),
                z.object({ kind: z.literal("create"), name: z.string().trim().min(1).max(80) }),
                z.object({ kind: z.literal("skip") }),
              ]),
              sets: z
                .array(
                  z.object({
                    type: z.enum(["WORKING", "WARMUP"]),
                    weightKg: z.number().min(0).max(1000).nullable(),
                    reps: z.number().int().min(1).max(200),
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
    const parsed = commitSchema.parse(input);
    return commitImport(parsed.workouts as CommitWorkout[], parsed.learnAliases);
  });
}

export async function undoImportBatchAction(input: { batchId: string }) {
  return run(async () => ({
    removed: await undoImportBatch(
      z.string().min(1).max(100).parse(input.batchId),
    ),
  }));
}
