import { ListGroup } from "@/components/ui/list";
import { cn } from "@/lib/utils";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Mon–Sun dots for the current week: filled = trained that day. */
export function WeekStrip({ trained, todayIndex }: { trained: boolean[]; todayIndex: number }) {
  const trainedNames = DAYS.filter((_, index) => trained[index]);
  return (
    <ListGroup
      role="img"
      aria-label={
        trainedNames.length > 0
          ? `This week you trained on ${trainedNames.join(", ")}`
          : "No workouts yet this week"
      }
      className="flex justify-between px-5 py-3"
    >
      {DAYS.map((day, index) => (
        <span key={day} className="flex flex-col items-center gap-1.5" aria-hidden>
          <span
            className={cn(
              "text-[0.6875rem]",
              index === todayIndex ? "font-semibold text-fg" : "text-fg-subtle",
            )}
          >
            {day[0]}
          </span>
          <span
            className={cn(
              "size-2.5 rounded-full",
              trained[index]
                ? "bg-accent"
                : index === todayIndex
                  ? "border border-fg-muted"
                  : "border border-border-strong",
            )}
          />
        </span>
      ))}
    </ListGroup>
  );
}
