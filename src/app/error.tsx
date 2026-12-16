"use client";

// Error boundary for every route below the root layout: a calm fallback in
// the app's own chrome instead of Next's generic "This page couldn't load".
import { RotateCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : null;

  return (
    <div className="mx-auto max-w-sm pt-10 text-center">
      <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-surface-2">
        <TriangleAlert className="size-6 text-fg-muted" aria-hidden />
      </span>
      <h1 className="text-xl font-semibold tracking-tight">This page didn’t load</h1>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted">
        Usually a dropped connection. Try again, or go back to Today.
      </p>
      <div className="mt-5 flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex items-center gap-2 rounded-field bg-accent px-4 py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover"
        >
          <RotateCw className="size-4" aria-hidden />
          Try again
        </button>
        <Link
          href="/"
          className="rounded-field bg-surface-2 px-4 py-2.5 text-sm font-medium text-fg hover:bg-border"
        >
          Today
        </Link>
      </div>
      {digest && <p className="mt-6 text-xs text-fg-subtle tabular-nums">Ref {digest}</p>}
    </div>
  );
}
