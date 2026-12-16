"use client";

// In-app confirmation, replacing native window.confirm — themed, animated,
// and keyboard-dismissable like everything else.
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet } from "./sheet";

export function ConfirmSheet({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  destructive = false,
  busy = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="text-sm leading-relaxed text-fg-muted">{description}</p>
      <div className="mt-5 flex gap-2">
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-field py-2.5 text-sm font-medium disabled:opacity-60",
            destructive
              ? "bg-danger-soft text-danger hover:bg-danger/15"
              : "bg-accent text-on-accent hover:bg-accent-hover",
          )}
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {confirmLabel}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="flex-1 rounded-field bg-surface-2 py-2.5 text-sm font-medium text-fg hover:bg-border"
        >
          Cancel
        </button>
      </div>
    </Sheet>
  );
}
