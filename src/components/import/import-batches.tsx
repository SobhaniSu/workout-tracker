"use client";

// Every past import (and the dev sample data) is visible and reversible —
// migrations you can trust are migrations you can undo.
import { Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { plural } from "@/lib/utils";
import { undoImportBatchAction } from "@/server/actions/import";
import type { ImportBatchDTO } from "@/server/services/import";

export function ImportBatches({ batches }: { batches: ImportBatchDTO[] }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<ImportBatchDTO | null>(null);
  const [busy, setBusy] = useState(false);

  if (batches.length === 0) return null;

  async function undo(batch: ImportBatchDTO) {
    setBusy(true);
    await undoImportBatchAction({ batchId: batch.batchId });
    setBusy(false);
    setConfirm(null);
    router.refresh();
  }

  return (
    <section className="mt-10">
      <h2 className="mb-3 text-xs font-medium tracking-wide text-fg-subtle uppercase">
        Previous imports
      </h2>
      <div className="overflow-hidden rounded-card border border-border bg-surface">
        {batches.map((batch, index) => (
          <div
            key={batch.batchId}
            className={
              "flex items-center justify-between gap-3 px-4 py-3" +
              (index > 0 ? " border-t border-border" : "")
            }
          >
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {batch.batchId === "sample-data"
                  ? "Sample data"
                  : `Import · ${new Date(batch.importedAt).toLocaleDateString("en-GB")}`}
              </p>
              <p className="text-xs text-fg-subtle tabular-nums">
                {plural(batch.workouts, "workout")} · {batch.firstDate} –{" "}
                {batch.lastDate}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirm(batch)}
              className="flex shrink-0 items-center gap-1.5 rounded-field border border-border px-3 py-1.5 text-xs font-medium text-fg-muted hover:bg-danger-soft hover:text-danger"
            >
              <Undo2 className="size-3.5" />
              Undo
            </button>
          </div>
        ))}
      </div>

      <ConfirmSheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && void undo(confirm)}
        busy={busy}
        destructive
        title="Undo this import?"
        confirmLabel="Remove workouts"
        description={
          confirm
            ? `${plural(confirm.workouts, "workout")} (${confirm.firstDate} – ${confirm.lastDate}) will be removed and personal records recalculated. Your source text is unaffected — you can re-import any time.`
            : ""
        }
      />
    </section>
  );
}
