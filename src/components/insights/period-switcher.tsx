"use client";

// The period lives in the URL (?period=quarter), so the server loads only
// that period's data. The control flips at once; while the page loads it
// marks itself data-pending, which the page uses to dim stale content.
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { Segmented } from "@/components/ui/segmented";
import type { ProgressPeriod } from "@/types/analytics";

const PERIODS = [
  { value: "month", label: "Month" },
  { value: "quarter", label: "Quarter" },
  { value: "year", label: "Year" },
] as const;

export function PeriodSwitcher({ period }: { period: ProgressPeriod }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(period);

  function choose(next: ProgressPeriod) {
    startTransition(() => {
      setShown(next);
      router.replace(next === "month" ? "/insights" : `/insights?period=${next}`, {
        scroll: false,
      });
    });
  }

  return (
    <div data-pending={pending ? "" : undefined}>
      <Segmented options={PERIODS} value={shown} onChange={choose} ariaLabel="Period" />
    </div>
  );
}
