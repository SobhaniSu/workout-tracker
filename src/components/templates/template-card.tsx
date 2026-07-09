"use client";

import { EllipsisVertical, Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Menu, MenuItem } from "@/components/ui/menu";
import { plural } from "@/lib/utils";
import {
  deleteTemplateAction,
  duplicateTemplateAction,
  setTemplateArchivedAction,
} from "@/server/actions/templates";
import { startWorkoutAction } from "@/server/actions/workouts";
import type { TemplateListItemDTO } from "@/types/templates";

export function TemplateCard({ template }: { template: TemplateListItemDTO }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    const result = await startWorkoutAction({ source: "template", id: template.id });
    if (!result.ok) {
      setError(result.error);
      setBusy(false);
      return;
    }
    router.push("/workouts/active");
  }

  async function act(fn: () => Promise<{ ok: boolean }>) {
    setBusy(true);
    await fn();
    router.refresh();
    setBusy(false);
  }

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-2">
        <Link
          href={`/templates/${template.id}`}
          className="min-w-0 flex-1 hover:text-accent"
        >
          <h3 className="truncate text-sm font-semibold tracking-tight">
            {template.name}
          </h3>
        </Link>
        <div className="relative flex shrink-0 items-center gap-1">
          {!template.archived && (
            <button
              type="button"
              aria-label={`Start ${template.name}`}
              disabled={busy}
              onClick={() => void start()}
              className="flex size-7 items-center justify-center rounded-md bg-accent-soft text-accent hover:bg-accent/25 disabled:opacity-50"
            >
              <Play className="size-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="Template options"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex size-7 items-center justify-center rounded-md text-fg-muted hover:bg-surface-2"
          >
            <EllipsisVertical className="size-4" />
          </button>
          <Menu open={menuOpen} onClose={() => setMenuOpen(false)}>
            <MenuItem
              onSelect={() => {
                setMenuOpen(false);
                router.push(`/templates/${template.id}`);
              }}
            >
              Edit
            </MenuItem>
            <MenuItem
              disabled={busy}
              onSelect={() => {
                setMenuOpen(false);
                void act(() => duplicateTemplateAction({ templateId: template.id }));
              }}
            >
              Duplicate
            </MenuItem>
            <MenuItem
              disabled={busy}
              onSelect={() => {
                setMenuOpen(false);
                void act(() =>
                  setTemplateArchivedAction({
                    templateId: template.id,
                    archived: !template.archived,
                  }),
                );
              }}
            >
              {template.archived ? "Restore" : "Archive"}
            </MenuItem>
            <MenuItem
              danger
              disabled={busy}
              onSelect={() => {
                setMenuOpen(false);
                setConfirmDelete(true);
              }}
            >
              Delete
            </MenuItem>
          </Menu>
        </div>
      </div>
      <p className="mt-1 truncate text-xs text-fg-muted">
        {template.exerciseNames.slice(0, 4).join(", ")}
        {template.exerciseNames.length > 4 &&
          ` +${template.exerciseNames.length - 4}`}
      </p>
      <p className="mt-2 text-xs text-fg-subtle">
        {plural(template.exerciseCount, "exercise")} ·{" "}
        {plural(template.setCount, "set")}
      </p>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}

      <ConfirmSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() =>
          void act(async () => {
            const result = await deleteTemplateAction({ templateId: template.id });
            setConfirmDelete(false);
            return result;
          })
        }
        busy={busy}
        destructive
        title="Delete template?"
        confirmLabel="Delete"
        description={`“${template.name}” will be removed. Past workouts are not affected.`}
      />
    </Card>
  );
}
