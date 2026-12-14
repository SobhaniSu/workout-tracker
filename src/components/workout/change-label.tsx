import { cn } from "@/lib/utils";
import type { ChangeDTO } from "@/types/workout";

// "+1 rep" / "−2.5 kg" / "Same" — gains in green, drops in a
// quiet grey (an off day is normal, not an alarm).
const TONE_CLASS = {
  up: "text-success",
  down: "text-fg-muted",
  neutral: "text-fg-subtle",
} as const;

export function ChangeLabel({ change, className }: { change: ChangeDTO; className?: string }) {
  return (
    <span className={cn("shrink-0 text-[0.8125rem] font-medium tabular-nums", TONE_CLASS[change.tone], className)}>
      {change.label}
    </span>
  );
}
