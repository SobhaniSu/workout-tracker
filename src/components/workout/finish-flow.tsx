"use client";

// Finish confirmation + post-save summary. Drains the mutation queue before
// finishing so every logged set is persisted ahead of the finalize call.
import { Check, Loader2, Trophy } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { PR_TYPE_LABELS } from "@/lib/constants";
import { clearSessionSnapshot } from "@/lib/session-snapshot";
import { formatVolumeKg, formatWeight } from "@/lib/utils";
import { saveWorkoutAsTemplateAction } from "@/server/actions/templates";
import { finishWorkoutAction } from "@/server/actions/workouts";
import type { WorkoutSummaryDTO } from "@/types/workout";

function prValueLabel(pr: WorkoutSummaryDTO["prs"][number]): string {
  switch (pr.type) {
    case "MAX_WEIGHT":
      return `${formatWeight(pr.value)} kg${pr.reps ? ` × ${pr.reps}` : ""}`;
    case "MAX_E1RM":
      return `${formatWeight(Math.round(pr.value * 10) / 10)} kg e1RM`;
    case "MAX_REPS":
      return `${pr.value} reps`;
    case "MAX_SESSION_VOLUME":
      return formatVolumeKg(pr.value);
  }
}

export function FinishFlow({
  open,
  onClose,
  mode,
  workoutId,
  workoutName,
  stats,
  drain,
  onRename,
}: {
  open: boolean;
  onClose: () => void;
  mode: "active" | "edit";
  workoutId: string;
  workoutName: string;
  stats: {
    exerciseCount: number;
    loggedSets: number;
    plannedLeft: number;
    volumeKg: number;
  };
  drain: () => Promise<void>;
  onRename: (name: string) => void;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<WorkoutSummaryDTO | null>(null);
  const [templateState, setTemplateState] = useState<"idle" | "saving" | "saved">(
    "idle",
  );

  async function saveAsTemplate() {
    setTemplateState("saving");
    const result = await saveWorkoutAsTemplateAction({ workoutId });
    setTemplateState(result.ok ? "saved" : "idle");
  }

  async function handleFinish() {
    setSaving(true);
    setError(null);
    try {
      await drain();
      const result = await finishWorkoutAction({ workoutId });
      if (!result.ok) throw new Error(result.error);
      clearSessionSnapshot();
      if (mode === "edit") {
        router.push(`/workouts/${workoutId}`);
        return;
      }
      setSummary(result.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t finish the workout.");
    } finally {
      setSaving(false);
    }
  }

  function handleDone() {
    router.push(`/workouts/${workoutId}`);
  }

  return (
    <Sheet
      open={open}
      onClose={summary ? handleDone : onClose}
      title={summary ? "Workout complete" : mode === "edit" ? "Save changes?" : "Finish workout?"}
    >
      {summary ? (
        <div>
          <p className="text-sm text-fg-muted">
            {summary.name} · {summary.durationMin} min
          </p>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              { label: "Exercises", value: String(summary.exerciseCount) },
              { label: "Sets", value: String(summary.totalSets) },
              { label: "Volume", value: formatVolumeKg(summary.totalVolumeKg) },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl bg-surface-2 px-3 py-2.5">
                <p className="text-xs text-fg-subtle">{stat.label}</p>
                <p className="text-base font-semibold tracking-tight tabular-nums">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          {summary.prs.length > 0 && (
            <div className="mt-4 space-y-1.5">
              {summary.prs.map((pr, index) => (
                <motion.div
                  key={`${pr.exerciseName}-${pr.type}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + index * 0.08 }}
                  className="flex items-center justify-between rounded-xl border border-warning/25 bg-warning/8 px-3.5 py-2.5"
                >
                  <span className="flex items-center gap-2.5 text-sm">
                    <Trophy className="size-4 text-warning" />
                    <span>
                      <span className="font-medium">{pr.exerciseName}</span>
                      <span className="ml-1.5 text-fg-muted">
                        {PR_TYPE_LABELS[pr.type]}
                      </span>
                    </span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {prValueLabel(pr)}
                  </span>
                </motion.div>
              ))}
            </div>
          )}

          {summary.nextRecommendations.length > 0 && (
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-medium tracking-wide text-fg-subtle uppercase">
                Next time
              </p>
              <div className="space-y-1">
                {summary.nextRecommendations.map((rec) => (
                  <p
                    key={rec.exerciseName}
                    className="flex items-baseline justify-between text-sm"
                  >
                    <span className="text-fg-muted">{rec.exerciseName}</span>
                    <span className="font-medium tabular-nums">
                      {rec.targetWeightKg !== null
                        ? `${formatWeight(rec.targetWeightKg)} kg × ${rec.targetReps}`
                        : `${rec.targetReps} reps`}
                    </span>
                  </p>
                ))}
              </div>
            </div>
          )}

          {summary.baselineCount > 0 && (
            <p className="mt-3 text-xs text-fg-subtle">
              Baseline records set for{" "}
              {summary.baselineCount === 1
                ? "1 exercise"
                : `${summary.baselineCount} exercises`}{" "}
              — future sessions measure against them.
            </p>
          )}

          {summary.completedGoals.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {summary.completedGoals.map((goal) => (
                <p
                  key={goal.id}
                  className="rounded-xl bg-success-soft px-3.5 py-2.5 text-sm text-success"
                >
                  Goal reached: {goal.title}
                </p>
              ))}
            </div>
          )}

          <div className="mt-5 flex gap-2">
            {mode === "active" && (
              <button
                type="button"
                disabled={templateState !== "idle"}
                onClick={() => void saveAsTemplate()}
                className="flex flex-1 items-center justify-center gap-2 rounded-field bg-surface-2 py-2.5 text-sm font-medium text-fg hover:bg-border disabled:opacity-80"
              >
                {templateState === "saving" && (
                  <Loader2 className="size-4 animate-spin" />
                )}
                {templateState === "saved" ? (
                  <>
                    <Check className="size-4 text-success" /> Template saved
                  </>
                ) : (
                  "Save as template"
                )}
              </button>
            )}
            <button
              type="button"
              onClick={handleDone}
              className="flex-1 rounded-field bg-accent py-2.5 text-sm font-medium text-white hover:bg-accent-hover"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <div>
          <input
            defaultValue={workoutName}
            aria-label="Workout name"
            onBlur={(event) => onRename(event.target.value)}
            className="mb-4 w-full rounded-field border border-border bg-bg px-3 py-2 text-sm font-medium outline-none focus:border-accent"
          />
          <p className="text-sm text-fg-muted">
            {stats.exerciseCount}{" "}
            {stats.exerciseCount === 1 ? "exercise" : "exercises"} ·{" "}
            {stats.loggedSets} {stats.loggedSets === 1 ? "set" : "sets"} ·{" "}
            {formatVolumeKg(stats.volumeKg)}
          </p>
          {stats.plannedLeft > 0 && (
            <p className="mt-2 text-sm text-fg-muted">
              {stats.plannedLeft} planned {stats.plannedLeft === 1 ? "set" : "sets"}{" "}
              weren’t logged — they’ll be removed.
            </p>
          )}
          {error && (
            <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={handleFinish}
              disabled={saving}
              className="flex flex-1 items-center justify-center gap-2 rounded-field bg-accent py-2.5 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
            >
              {saving && <Loader2 className="size-4 animate-spin" />}
              {mode === "edit" ? "Save changes" : "Finish"}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 rounded-field bg-surface-2 py-2.5 text-sm font-medium text-fg hover:bg-border"
            >
              {mode === "edit" ? "Keep editing" : "Keep training"}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
