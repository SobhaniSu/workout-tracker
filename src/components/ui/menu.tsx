"use client";

// Lightweight dropdown menu. Closes on outside click and Escape — the two
// behaviors the previous hand-rolled menus were missing. Render inside a
// `relative` container.
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { EASE } from "@/lib/motion";
import { cn } from "@/lib/utils";

export function Menu({
  open,
  onClose,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <div
            className="fixed inset-0 z-20"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            role="menu"
            initial={{ opacity: 0, scale: 0.95, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -4 }}
            transition={{ duration: 0.15, ease: EASE }}
            className={cn(
              "absolute top-full right-0 z-30 mt-1 w-48 overflow-hidden rounded-xl border border-border bg-surface-2 py-1 shadow-2xl",
              className,
            )}
          >
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export function MenuItem({
  danger,
  disabled,
  onSelect,
  children,
}: {
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "block w-full px-3 py-2 text-left text-sm disabled:opacity-40",
        danger
          ? "text-danger hover:bg-surface"
          : "text-fg-muted hover:bg-surface hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}
