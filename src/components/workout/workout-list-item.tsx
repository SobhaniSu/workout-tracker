import { Trophy } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatShortDate } from "@/lib/dates";
import { formatVolumeKg, plural } from "@/lib/utils";
import type { HistoryItemDTO } from "@/types/workout";

// One completed workout in a list — shared by the dashboard and history so
// the two never drift apart.
export function WorkoutListItem({
  item,
  showExercises = false,
}: {
  item: HistoryItemDTO;
  showExercises?: boolean;
}) {
  return (
    <Link
      href={`/workouts/${item.id}`}
      className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3.5 transition-colors hover:border-border-strong"
    >
      <span className="min-w-0">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold tracking-tight">
            {item.name}
          </span>
          {item.prCount > 0 && (
            <Badge variant="accent" className="shrink-0">
              <Trophy className="size-3" />
              {item.prCount}
            </Badge>
          )}
        </span>
        <span className="mt-0.5 block text-xs text-fg-muted">
          {formatShortDate(item.date)}
          {item.location ? ` · ${item.location}` : ""}
          {" · "}
          {showExercises && `${plural(item.exerciseCount, "exercise")} · `}
          {plural(item.setCount, "set")}
          {item.durationMin ? ` · ${item.durationMin} min` : ""}
        </span>
      </span>
      <span className="shrink-0 text-sm font-medium text-fg-muted tabular-nums">
        {formatVolumeKg(item.volumeKg)}
      </span>
    </Link>
  );
}
