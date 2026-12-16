import { SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

// Every notFound() (a deleted workout, a stale link) and every unknown URL
// lands here, inside the app chrome — not on Next's built-in white page.
export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-sm pt-10 text-center">
      <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-surface-2">
        <SearchX className="size-6 text-fg-muted" aria-hidden />
      </span>
      <h1 className="text-xl font-semibold tracking-tight">Not found</h1>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted">
        This page doesn’t exist. The link may be old, or what it pointed to was
        deleted.
      </p>
      <Link
        href="/"
        className="mt-5 inline-flex items-center rounded-field bg-accent px-4 py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover"
      >
        Today
      </Link>
    </div>
  );
}
