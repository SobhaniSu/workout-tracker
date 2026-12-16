"use client";

// Import wizard: paste → preview with corrections → report. The server never
// writes anything until the user commits reviewed workouts.
//
// Exercise names are matched once per distinct name (not per occurrence):
// years of notes repeat the same ~50 names thousands of times. Mappings to
// existing exercises can be remembered as aliases for future imports.
import { CheckCircle2, Clock, FileUp, Loader2, MapPin, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { aliasesToLearn } from "@/lib/import/aliases";
import { normalizeName } from "@/lib/import/matching";
import { cn, formatWeight, plural } from "@/lib/utils";
import { commitImportAction, prepareImportAction } from "@/server/actions/import";
import type { CommitWorkout } from "@/server/services/import";
import type {
  ImportCommitResultDTO,
  ImportPreviewDTO,
  ImportWorkoutDTO,
} from "@/types/import";
import type { LibraryExerciseDTO } from "@/types/workout";

type Step = "input" | "preview" | "report";

type NameEntry = {
  key: string;
  rawName: string;
  count: number;
  matchedVia: "name" | "alias" | null;
  exerciseId: string | null;
  suggestion: { id: string; name: string } | null;
};

/** Distinct exercise names across the import, unmatched first, then by frequency. */
function collectNames(preview: ImportPreviewDTO): NameEntry[] {
  const byKey = new Map<string, NameEntry>();
  for (const workout of preview.workouts) {
    for (const exercise of workout.exercises) {
      const key = normalizeName(exercise.rawName);
      const entry = byKey.get(key);
      if (entry) {
        entry.count += 1;
        continue;
      }
      byKey.set(key, {
        key,
        rawName: exercise.rawName,
        count: 1,
        matchedVia: exercise.matchedVia,
        exerciseId: exercise.exerciseId,
        suggestion: exercise.suggestion,
      });
    }
  }
  return [...byKey.values()].sort(
    (a, b) =>
      Number(a.matchedVia !== null) - Number(b.matchedVia !== null) ||
      b.count - a.count,
  );
}

function initialChoice(entry: NameEntry): string {
  if (entry.exerciseId) return `ex:${entry.exerciseId}`;
  if (entry.suggestion) return `ex:${entry.suggestion.id}`;
  return "create";
}

/** Display status, recomputed client-side as the user fixes things. */
function workoutStatus(
  workout: ImportWorkoutDTO,
  date: string | null,
): ImportWorkoutDTO["status"] {
  if (workout.status === "duplicate") return "duplicate";
  const lowConfidence = workout.exercises.some((e) => e.sets.some((s) => s.lowConfidence));
  if (date === null || workout.issues.length > 0 || lowConfidence) return "needs-review";
  return "ready";
}

const STATUS_META: Record<
  ImportWorkoutDTO["status"],
  { label: string; className: string }
> = {
  ready: { label: "Ready", className: "bg-success-soft text-success" },
  "needs-review": { label: "Review", className: "bg-warning/10 text-warning" },
  duplicate: { label: "Duplicate", className: "bg-surface-2 text-fg-muted" },
};

function setsSummary(sets: ImportWorkoutDTO["exercises"][number]["sets"]): string {
  return sets
    .map((set) =>
      set.weightKg !== null
        ? `${formatWeight(set.weightKg)}×${set.reps}`
        : `BW×${set.reps}`,
    )
    .join(" · ");
}

export function ImportFlow({ library }: { library: LibraryExerciseDTO[] }) {
  const [step, setStep] = useState<Step>("input");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreviewDTO | null>(null);
  const [included, setIncluded] = useState<Record<string, boolean>>({});
  const [dates, setDates] = useState<Record<string, string>>({});
  const [nameChoices, setNameChoices] = useState<Record<string, string>>({});
  const [learn, setLearn] = useState(true);
  const [report, setReport] = useState<ImportCommitResultDTO | null>(null);

  const names = useMemo(() => (preview ? collectNames(preview) : []), [preview]);
  const libraryNames = useMemo(
    () => new Map(library.map((item) => [item.id, item.name])),
    [library],
  );

  function choiceFor(rawName: string): string {
    return nameChoices[normalizeName(rawName)] ?? "skip";
  }

  function choiceLabel(rawName: string): string {
    const choice = choiceFor(rawName);
    if (choice === "skip") return "skipped";
    if (choice === "create") return "new exercise";
    return libraryNames.get(choice.slice(3)) ?? "library exercise";
  }

  async function prepare() {
    setBusy(true);
    setError(null);
    const result = await prepareImportAction({ text });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const data = result.data;
    setPreview(data);
    setIncluded(
      Object.fromEntries(
        data.workouts.map((w) => [w.key, w.status !== "duplicate"]),
      ),
    );
    setDates({});
    setNameChoices(
      Object.fromEntries(collectNames(data).map((entry) => [entry.key, initialChoice(entry)])),
    );
    setStep("preview");
  }

  function effectiveDate(workout: ImportWorkoutDTO): string | null {
    return dates[workout.key] ?? workout.date;
  }

  function buildPayload(): CommitWorkout[] {
    if (!preview) return [];
    return preview.workouts
      .filter((w) => included[w.key] && effectiveDate(w) !== null)
      .map((w) => ({
        date: effectiveDate(w)!,
        name: w.name ?? "Workout",
        location: w.location,
        durationMin: w.durationMin,
        force: w.status === "duplicate",
        exercises: w.exercises.map((e) => {
          const choice = choiceFor(e.rawName);
          return {
            resolution:
              choice === "skip"
                ? ({ kind: "skip" } as const)
                : choice === "create"
                  ? ({ kind: "create", name: e.rawName } as const)
                  : ({ kind: "existing", exerciseId: choice.slice(3) } as const),
            notes: e.notes,
            sets: e.sets.map((set) => ({
              type: set.type,
              weightKg: set.weightKg,
              reps: set.reps,
            })),
          };
        }),
      }));
  }

  async function commit() {
    setBusy(true);
    setError(null);
    const learnAliases = learn
      ? aliasesToLearn(
          names.map((entry) => {
            const choice = nameChoices[entry.key] ?? "skip";
            return {
              rawName: entry.rawName,
              matchedVia: entry.matchedVia,
              exerciseId: choice.startsWith("ex:") ? choice.slice(3) : null,
            };
          }),
        )
      : [];
    const result = await commitImportAction({ workouts: buildPayload(), learnAliases });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setReport(result.data);
    setStep("report");
  }

  if (step === "input") {
    return (
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-fg-muted">
          Paste your workout notes below (or pick a .txt export). Dates start
          workouts, exercise names start blocks, and set lines like{" "}
          <span className="text-fg">80x8 80x8</span>,{" "}
          <span className="text-fg">3x10 @ 55kg</span> or{" "}
          <span className="text-fg">82,5 kg 8/8/7</span> are understood. You’ll
          review everything before anything is saved.
        </p>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={"12.03.2023\nPush\nBench Press\n80x8 80x8 77,5x6\n…"}
          rows={12}
          className="w-full resize-y rounded-card border border-border bg-surface px-4 py-3 font-mono text-sm outline-none placeholder:text-fg-subtle focus:border-fg-muted"
        />
        {error && (
          <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy || text.trim().length === 0}
            onClick={() => void prepare()}
            className="inline-flex h-10 items-center gap-2 rounded-field bg-accent px-5 text-sm font-medium text-on-accent hover:bg-accent-hover disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <FileUp className="size-4" />
            )}
            Preview import
          </button>
          <label className="cursor-pointer rounded-field border border-border px-4 py-2.5 text-sm font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">
            Open .txt file
            <input
              type="file"
              accept=".txt,text/plain"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                void file.text().then(setText);
              }}
            />
          </label>
        </div>
      </div>
    );
  }

  if (step === "preview" && preview) {
    const includedCount = preview.workouts.filter(
      (w) => included[w.key] && effectiveDate(w) !== null,
    ).length;
    const statuses = new Map(
      preview.workouts.map((w) => [w.key, workoutStatus(w, effectiveDate(w))]),
    );
    const countStatus = (status: ImportWorkoutDTO["status"]) =>
      [...statuses.values()].filter((value) => value === status).length;
    const unmatchedNames = names.filter((entry) => entry.matchedVia === null);
    return (
      <div className="space-y-4">
        <Card className="flex flex-wrap items-center gap-x-5 gap-y-1 p-4 text-sm">
          <span className="font-semibold">{plural(preview.totals.workouts, "workout")}</span>
          <span className="text-success">{countStatus("ready")} ready</span>
          <span className="text-warning">{countStatus("needs-review")} to review</span>
          <span className="text-fg-muted">{countStatus("duplicate")} duplicates</span>
          <span className="text-fg-subtle">{plural(preview.totals.sets, "set")}</span>
          {preview.unmatchedLines.length > 0 && (
            <span className="text-fg-subtle">
              {preview.unmatchedLines.length} unreadable lines kept out
            </span>
          )}
        </Card>

        {error && (
          <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}

        {preview.totals.workouts === 0 && (
          <Card className="p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <TriangleAlert className="size-4 text-warning" />
              No workout dates found
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">
              Each workout has to start with a line that holds only its date,
              for example <span className="text-fg">12.03.2024</span>,{" "}
              <span className="text-fg">12.03.</span>,{" "}
              <span className="text-fg">Montag, 12.03.2024</span> or{" "}
              <span className="text-fg">12. März 2024</span>. Without one,
              every line counts as unreadable. Your text starts with:
            </p>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-bg px-3 py-2 font-mono text-xs leading-relaxed text-fg-muted">
              {preview.unmatchedLines
                .slice(0, 6)
                .map((line) => line.text)
                .join("\n")}
            </pre>
          </Card>
        )}

        {names.length > 0 && (
          <Card className="p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-tight">Exercise names</h2>
              <span className="text-xs text-fg-subtle">
                {unmatchedNames.length === 0
                  ? "all recognized"
                  : `${unmatchedNames.length} of ${names.length} not recognized`}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-fg-muted">
              Match each name once. It applies to every workout in this import.
            </p>
            <div className="mt-3 space-y-2.5">
              {names.map((entry) => {
                const choice = nameChoices[entry.key] ?? "skip";
                return (
                  <div
                    key={entry.key}
                    className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] sm:items-center sm:gap-3"
                  >
                    <p className="flex min-w-0 items-center gap-2 text-sm">
                      <span className="truncate font-medium">{entry.rawName}</span>
                      <span className="shrink-0 text-xs text-fg-subtle tabular-nums">
                        ×{entry.count}
                      </span>
                      {entry.matchedVia === null && (
                        <span className="shrink-0 rounded-full bg-warning/10 px-2 py-0.5 text-xs text-warning">
                          {choice.startsWith("ex:") ? "check" : choice === "create" ? "new" : "skip"}
                        </span>
                      )}
                    </p>
                    <select
                      aria-label={`Match for ${entry.rawName}`}
                      value={choice}
                      onChange={(event) =>
                        setNameChoices((current) => ({
                          ...current,
                          [entry.key]: event.target.value,
                        }))
                      }
                      className={cn(
                        "w-full rounded-md border bg-bg px-2 py-1.5 text-sm",
                        entry.matchedVia === null ? "border-warning/50" : "border-border",
                      )}
                    >
                      {entry.suggestion && (
                        <option value={`ex:${entry.suggestion.id}`}>
                          {entry.suggestion.name} (suggested)
                        </option>
                      )}
                      <option value="create">Create “{entry.rawName}”</option>
                      <option value="skip">Skip this exercise</option>
                      <optgroup label="Library">
                        {library.map((item) => (
                          <option key={item.id} value={`ex:${item.id}`}>
                            {item.name}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                );
              })}
            </div>
            {unmatchedNames.length > 0 && (
              <label className="mt-3 flex items-center gap-2 text-xs text-fg-muted">
                <input
                  type="checkbox"
                  checked={learn}
                  onChange={(event) => setLearn(event.target.checked)}
                  className="size-4 accent-[var(--color-fg)]"
                />
                Remember these matches, so future imports recognize them
              </label>
            )}
          </Card>
        )}

        <div className="space-y-3">
          {preview.workouts.map((workout) => {
            const date = effectiveDate(workout);
            const isIncluded = (included[workout.key] ?? false) && date !== null;
            return (
              <Card
                key={workout.key}
                className={cn("p-4", !isIncluded && "opacity-55")}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label="Include workout"
                    checked={included[workout.key] ?? false}
                    onChange={(event) =>
                      setIncluded((current) => ({
                        ...current,
                        [workout.key]: event.target.checked,
                      }))
                    }
                    className="size-4 accent-[var(--color-fg)]"
                  />
                  {date === null ? (
                    <input
                      type="date"
                      aria-label="Workout date"
                      onChange={(event) =>
                        setDates((current) => ({
                          ...current,
                          [workout.key]: event.target.value,
                        }))
                      }
                      className="rounded-md border border-warning/50 bg-bg px-2 py-1 text-sm"
                    />
                  ) : (
                    <span className="text-sm font-semibold tabular-nums">{date}</span>
                  )}
                  <span className="text-sm text-fg-muted">
                    {workout.name ?? "Workout"}
                  </span>
                  {workout.location && (
                    <span className="inline-flex items-center gap-1 text-xs text-fg-subtle">
                      <MapPin className="size-3" aria-hidden="true" />
                      {workout.location}
                    </span>
                  )}
                  {workout.durationMin !== null && (
                    <span className="inline-flex items-center gap-1 text-xs text-fg-subtle tabular-nums">
                      <Clock className="size-3" aria-hidden="true" />
                      {workout.durationMin} min
                    </span>
                  )}
                  <span
                    className={cn(
                      "ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium",
                      STATUS_META[statuses.get(workout.key) ?? workout.status].className,
                    )}
                  >
                    {STATUS_META[statuses.get(workout.key) ?? workout.status].label}
                  </span>
                </div>

                {workout.issues.length > 0 && (
                  <ul className="mt-2 space-y-0.5">
                    {workout.issues.map((issue, index) => (
                      <li
                        key={index}
                        className="flex items-start gap-1.5 text-xs text-warning"
                      >
                        <TriangleAlert className="mt-0.5 size-3 shrink-0" />
                        {issue}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-3 space-y-1.5">
                  {workout.exercises.map((exercise) => (
                    <div key={exercise.key} className="text-xs">
                      <p className="truncate">
                        <span className="font-medium text-fg">{exercise.rawName}</span>
                        <span className="text-fg-subtle"> → {choiceLabel(exercise.rawName)}</span>
                        {exercise.notes && (
                          <span className="ml-1.5 text-fg-subtle italic">({exercise.notes})</span>
                        )}
                      </p>
                      <p className="truncate text-fg-muted tabular-nums">
                        {setsSummary(exercise.sets)}
                        {exercise.sets.some((set) => set.lowConfidence) && (
                          <span className="ml-1.5 text-warning" title="Ambiguous set notation — check values">
                            ⚠ check
                          </span>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>

        <div className="sticky bottom-20 flex items-center gap-2 rounded-card border border-border bg-surface-2/95 p-3 backdrop-blur-xl md:bottom-4">
          <button
            type="button"
            disabled={busy || includedCount === 0}
            onClick={() => void commit()}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-field bg-accent px-5 text-sm font-medium text-on-accent hover:bg-accent-hover disabled:opacity-50"
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            Import {plural(includedCount, "workout")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setStep("input")}
            className="h-10 rounded-field bg-surface px-4 text-sm font-medium text-fg-muted hover:text-fg"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  if (step === "report" && report) {
    return (
      <Card className="p-6">
        <p className="flex items-center gap-2 text-base font-semibold tracking-tight">
          <CheckCircle2 className="size-5 text-success" />
          Import complete
        </p>
        <p className="mt-2 text-sm text-fg-muted">
          {plural(report.created, "workout")} imported
          {report.skipped > 0 && `, ${report.skipped} skipped`}
          {report.exercisesCreated > 0 &&
            `, ${plural(report.exercisesCreated, "new exercise")} created`}
          . Personal records were recalculated across your full history.
        </p>
        {report.aliasesLearned > 0 && (
          <p className="mt-1.5 text-sm text-fg-muted">
            Remembered {plural(report.aliasesLearned, "exercise name")}: future
            imports will recognize them automatically.
          </p>
        )}
        <div className="mt-5 flex gap-2">
          <Link
            href="/workouts"
            className="rounded-field bg-accent px-4 py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover"
          >
            View timeline
          </Link>
          <Link
            href="/insights"
            className="rounded-field bg-surface-2 px-4 py-2.5 text-sm font-medium text-fg hover:bg-border"
          >
            See insights
          </Link>
        </div>
      </Card>
    );
  }

  return null;
}
