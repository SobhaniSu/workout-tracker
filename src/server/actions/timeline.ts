"use server";

import { z } from "zod";
import { getTimeline } from "@/server/services/analytics";
import { getUserTimeZone } from "@/server/timezone";
import type { TimelinePageDTO } from "@/types/analytics";
import type { ActionResult } from "@/types/workout";

const cursorSchema = z.iso.datetime();

/** The next page of whole months before `cursor` (from the previous page). */
export async function loadEarlierTimelineAction(
  cursor: string,
): Promise<ActionResult<TimelinePageDTO>> {
  try {
    const before = new Date(cursorSchema.parse(cursor));
    return { ok: true, data: await getTimeline(await getUserTimeZone(), before) };
  } catch (error) {
    console.error("[timeline-action]", error);
    return { ok: false, error: "Couldn't load earlier months. Try again." };
  }
}
