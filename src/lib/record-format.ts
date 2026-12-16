// How a personal record reads, wherever it's shown (Today, workout detail,
// finish summary, exercise page, Progress): one vocabulary and one value
// format everywhere, and RECORD_ORDER everywhere except the finish summary,
// which keeps the server's order until 2.1 regroups it per exercise. Plain
// data, so client components can import it too.
import type { PersonalRecordType } from "@prisma/client";
import { formatSet } from "./compare";
import { formatVolumeKg, formatWeight, plural } from "./utils";

/** Display order: the set you'd quote first leads. */
export const RECORD_ORDER: PersonalRecordType[] = [
  "MAX_WEIGHT",
  "MAX_E1RM",
  "MAX_REPS",
  "MAX_SESSION_VOLUME",
];

/** "Heaviest · 10 Dec", "Est. 1RM · 52.8 kg". */
export const RECORD_LABELS: Record<PersonalRecordType, string> = {
  MAX_WEIGHT: "Heaviest",
  MAX_E1RM: "Est. 1RM",
  MAX_REPS: "Most reps",
  MAX_SESSION_VOLUME: "Session volume",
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
