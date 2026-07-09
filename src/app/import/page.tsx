import type { Metadata } from "next";
import { ImportBatches } from "@/components/import/import-batches";
import { ImportFlow } from "@/components/import/import-flow";
import { PageHeader } from "@/components/ui/page-header";
import { getExerciseLibrary } from "@/server/services/exercises";
import { getImportBatches } from "@/server/services/import";

export const metadata: Metadata = { title: "Import" };
export const dynamic = "force-dynamic";

export default async function ImportPage() {
  const [library, batches] = await Promise.all([
    getExerciseLibrary(),
    getImportBatches(),
  ]);
  return (
    <>
      <PageHeader
        title="Import"
        description="Bring your Apple Notes history into structured data"
      />
      <ImportFlow library={library} />
      <ImportBatches batches={batches} />
    </>
  );
}
