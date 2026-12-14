// How a personal record reads, wherever it's shown (exercise page, Progress).
import type { PersonalRecordType } from "@prisma/client";
import { formatSet } from "./compare";
import { formatVolumeKg, formatWeight, plural } from "./utils";

/** Display order: the set you'd quote first leads. */
export const RECORD_ORDER: PersonalRecordType[] = [
  "MAX_WEIGHT",
  "MAX_REPS",
  "MAX_E1RM",
  "MAX_SESSION_VOLUME",
];

/** Short names for list rows: "Top weight · 10 Dec". */
export const RECORD_SHORT: Record<PersonalRecordType, string> = {
  MAX_WEIGHT: "Top weight",
  MAX_E1RM: "Top e1RM",
  MAX_REPS: "Top reps",
  MAX_SESSION_VOLUME: "Top volume",
};

/** "45 kg × 5", "52.8 kg", "11 reps", "2,340 kg". */
export function formatRecordValue(record: {
  type: PersonalRecordType;
  value: number;
  reps: number | null;
}): string {
  switch (record.type) {
    case "MAX_WEIGHT":
      return record.reps !== null
        ? formatSet({ weightKg: record.value, reps: record.reps })
        : `${formatWeight(record.value)} kg`;
    case "MAX_E1RM":
      return `${formatWeight(Math.round(record.value * 10) / 10)} kg`;
    case "MAX_REPS":
      return plural(record.value, "rep");
    case "MAX_SESSION_VOLUME":
      return formatVolumeKg(record.value);
  }
}
