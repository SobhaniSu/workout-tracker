"use client";

// Registers the service worker and surfaces updates as a quiet, dismissible
// toast. Philosophy: a new version never interrupts — it waits for the user
// (or the next launch).
//
// Production only: in development, script chunks keep stable URLs, so the
// worker's cache-first strategy would keep serving stale code after edits.
// Development actively removes any worker left over from earlier sessions.
import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";

export function ServiceWorkerRegister() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) =>
          Promise.all(registrations.map((registration) => registration.unregister())),
        );
      return;
    }
    let reloading = false;

    void navigator.serviceWorker.register("/sw.js").then((registration) => {
      if (registration.waiting) setWaiting(registration.waiting);
      registration.addEventListener("updatefound", () => {
        const installing = registration.installing;
        installing?.addEventListener("statechange", () => {
          if (
            installing.state === "installed" &&
            navigator.serviceWorker.controller
          ) {
            setWaiting(installing);
          }
        });
      });
    });

    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
  }, []);

  if (!waiting) return null;
  return (
    <div className="fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-xl border border-border bg-surface-2/95 px-4 py-2.5 backdrop-blur-xl md:inset-x-auto md:right-6 md:bottom-6">
      <p className="text-sm font-medium">Update ready</p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => waiting.postMessage({ type: "SKIP_WAITING" })}
          className="flex items-center gap-1.5 rounded-md bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent/25"
        >
          <RefreshCw className="size-3" />
          Reload
        </button>
        <button
          type="button"
          onClick={() => setWaiting(null)}
          className="rounded-md px-2 py-1 text-xs font-medium text-fg-muted hover:text-fg"
        >
          Later
        </button>
      </div>
    </div>
  );
}
