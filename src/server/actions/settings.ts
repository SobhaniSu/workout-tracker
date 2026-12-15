"use server";

import { signOut } from "@/auth";
import { runIntegrityChecks, type IntegrityReport } from "@/server/services/integrity";
import { getUserTimeZone } from "@/server/timezone";
import type { ActionResult } from "@/types/workout";

/** The full data audit, on request — too slow to run on every Settings view. */
export async function checkDataAction(): Promise<ActionResult<IntegrityReport>> {
  try {
    return { ok: true, data: await runIntegrityChecks(await getUserTimeZone()) };
  } catch (error) {
    console.error("[action] checkData", error);
    return { ok: false, error: "The check couldn't run. Try again." };
  }
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/signin" });
}
