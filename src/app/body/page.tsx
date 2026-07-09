import { Ruler } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Body" };

export default function BodyPage() {
  return (
    <>
      <PageHeader
        title="Body"
        description="Weight, measurements, and progress photos"
      />
      <EmptyState
        icon={Ruler}
        title="No measurements yet"
        description="Track body weight, waist, chest, arms, and legs over time with graphs — plus progress photos."
      />
    </>
  );
}
