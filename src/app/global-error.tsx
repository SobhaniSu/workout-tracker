"use client";

// Last-resort boundary for errors in the root layout itself. It replaces the
// whole document, so it brings its own <html>/<body> and the global styles;
// otherwise Next's default follows the OS colour scheme (white in light mode).
import "./globals.css";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  console.error(error);
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <title>NITOR</title>
        <div className="mx-auto max-w-sm px-5 pt-24 text-center">
          <h1 className="text-xl font-semibold tracking-tight">NITOR didn’t load</h1>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            Usually a dropped connection. Try again in a moment.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-5 rounded-field bg-accent px-4 py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
