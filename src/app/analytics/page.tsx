import { ChartLine } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return (
    <>
      <PageHeader
        title="Analytics"
        description="Volume, frequency, and strength progression"
      />
      <EmptyState
        icon={ChartLine}
        title="Charts need data"
        description="Weekly volume, per-muscle breakdowns, consistency, and strength trends will render here once you have workouts logged."
      />
    </>
  );
}
