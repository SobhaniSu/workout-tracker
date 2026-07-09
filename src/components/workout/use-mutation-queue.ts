"use client";

// Serialized mutation queue: one server action in flight at a time, in tap
// order, so rapid logging can never race. Failures halt the queue in an
// explicit error state (nothing is dropped); retry resumes from the failed
// task. Optimistic temp ids are translated to real ids at execution time.
import { useCallback, useRef, useState } from "react";
import type { ActionResult } from "@/types/workout";

export type QueueStatus = "idle" | "syncing" | "error";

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

  const process = useCallback(async () => {
    if (processing.current) return;
    processing.current = true;
    setStatus("syncing");
    while (queue.current.length > 0) {
      const task = queue.current[0];
      try {
        const result = await task.run(mapId);
        if (!result.ok) throw new Error(result.error);
        task.onSuccess?.(result.data);
        queue.current.shift();
        setPendingCount(queue.current.length);
      } catch (error) {
        console.error("[mutation-queue]", error);
        processing.current = false;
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
