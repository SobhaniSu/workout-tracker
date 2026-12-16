import { cn } from "@/lib/utils";
import type { ChangeDTO } from "@/types/workout";

// "+1 rep" / "−2.5 kg" / "Same" — the sign carries the direction, so no
// colour: gains read brighter, drops and "same" quiet (an off day is normal,
// not an alarm). Bronze stays reserved for the action and the rise.
const TONE_CLASS = {
  up: "text-fg",
  down: "text-fg-muted",
  neutral: "text-fg-muted",
} as const;

export function ChangeLabel({ change, className }: { change: ChangeDTO; className?: string }) {
  return (
    <span className={cn("shrink-0 text-[0.8125rem] font-medium tabular-nums", TONE_CLASS[change.tone], className)}>
      {change.label}
    </span>
  );
}
