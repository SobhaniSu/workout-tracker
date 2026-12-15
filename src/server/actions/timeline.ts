"use server";

import { z } from "zod";
import { normalizeTimeZone } from "@/lib/timezone";
import { getTimeline } from "@/server/services/analytics";
import type { TimelinePageDTO } from "@/types/analytics";
import type { ActionResult } from "@/types/workout";

const cursorSchema = z.iso.datetime();

/**
 * The next page of whole months before `cursor`, cut in the same zone as the
 * page it continues (the cursor is a month start in that zone; a different
 * zone would split a month across two pages).
 */
export async function loadEarlierTimelineAction(input: {
  cursor: string;
  timeZone: string;
}): Promise<ActionResult<TimelinePageDTO>> {
  try {
    const before = new Date(cursorSchema.parse(input.cursor));
    return { ok: true, data: await getTimeline(normalizeTimeZone(input.timeZone), before) };
  } catch (error) {
    console.error("[timeline-action]", error);
    return { ok: false, error: "Couldn't load earlier months. Try again." };
  }
}
