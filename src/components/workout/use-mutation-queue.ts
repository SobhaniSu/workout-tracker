"use client";

// Serialized mutation queue: one server action in flight at a time, in tap
// order, so rapid logging can never race. Two failure classes:
// - transport (offline, flaky gym WiFi): auto-retry with exponential
//   backoff and on the browser's `online` signal — status "retrying"
// - application (validation, not-found): halt loudly with manual retry
// Nothing is ever dropped. Optimistic temp ids are translated to real ids
// at execution time.
import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionResult } from "@/types/workout";

export type QueueStatus = "idle" | "syncing" | "retrying" | "error";

/** Network-shaped failures: the request never reached application code. */
function isTransportError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  const message = error instanceof Error ? error.message : String(error);
  return /fetch failed|failed to fetch|network|load failed|econn|socket/i.test(
    message,
  );
}

const MAX_BACKOFF_MS = 30_000;

type Task = {
  /** Tasks with the same key still waiting in the queue are replaced (coalescing). */
  key?: string;
  run: (mapId: (id: string) => string) => Promise<ActionResult<unknown>>;
  onSuccess?: (data: unknown) => void;
};

export function useMutationQueue() {
  const queue = useRef<Task[]>([]);
  const processing = useRef(false);
  const idMap = useRef(new Map<string, string>());
  const drainWaiters = useRef<{ resolve: () => void; reject: (e: Error) => void }[]>([]);
  const [status, setStatus] = useState<QueueStatus>("idle");
  const [pendingCount, setPendingCount] = useState(0);

  const mapId = useCallback(
    (id: string) => idMap.current.get(id) ?? id,
    [],
  );

  const registerId = useCallback((tempId: string, realId: string) => {
    idMap.current.set(tempId, realId);
  }, []);

  const attempts = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Self-scheduling indirection: the retry timer calls whatever the latest
  // process closure is, without referencing it before declaration.
  const processRef = useRef<() => void>(() => {});

  const process = useCallback(async () => {
    if (processing.current) return;
    if (retryTimer.current) {
      clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
    processing.current = true;
    setStatus("syncing");
    while (queue.current.length > 0) {
      const task = queue.current[0];
      try {
        const result = await task.run(mapId);
        if (!result.ok) throw new Error(result.error);
        task.onSuccess?.(result.data);
        queue.current.shift();
        attempts.current = 0;
        setPendingCount(queue.current.length);
      } catch (error) {
        processing.current = false;
        if (isTransportError(error)) {
          // Offline or flaky connection: keep everything queued and retry
          // automatically — backoff doubles up to 30 s, `online` resets it.
          attempts.current += 1;
          const delay = Math.min(
            1000 * 2 ** (attempts.current - 1),
            MAX_BACKOFF_MS,
          );
          setStatus("retrying");
          retryTimer.current = setTimeout(() => {
            processRef.current();
          }, delay);
          const waiters = drainWaiters.current.splice(0);
          for (const waiter of waiters) {
            waiter.reject(
              new Error("You’re offline — changes are queued and will sync."),
            );
          }
          return;
        }
        console.error("[mutation-queue]", error);
        setStatus("error");
        const waiters = drainWaiters.current.splice(0);
        for (const waiter of waiters) {
          waiter.reject(
            error instanceof Error ? error : new Error("Save failed."),
          );
        }
        return;
      }
    }
    processing.current = false;
    setStatus("idle");
    const waiters = drainWaiters.current.splice(0);
    for (const waiter of waiters) waiter.resolve();
  }, [mapId]);

  // Reconnection is the strongest retry signal — act on it immediately.
  useEffect(() => {
    processRef.current = () => {
      void process();
    };
    const onOnline = () => {
      attempts.current = 0;
      void process();
    };
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
  }, [process]);

  const enqueue = useCallback(
    (task: Task) => {
      if (task.key) {
        const startIndex = processing.current ? 1 : 0;
        const existing = queue.current.findIndex(
          (queued, index) => index >= startIndex && queued.key === task.key,
        );
        if (existing >= 0) {
          queue.current[existing] = task;
          setPendingCount(queue.current.length);
          void process();
          return;
        }
      }
      queue.current.push(task);
      setPendingCount(queue.current.length);
      void process();
    },
    [process],
  );

  const retry = useCallback(() => {
    void process();
  }, [process]);

  /** Resolves when every queued mutation has persisted (used before finishing). */
  const drain = useCallback(() => {
    if (!processing.current && queue.current.length === 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => {
      drainWaiters.current.push({ resolve, reject });
      void process();
    });
  }, [process]);

  return { enqueue, retry, drain, status, pendingCount, registerId, mapId };
}

export type MutationQueue = ReturnType<typeof useMutationQueue>;
