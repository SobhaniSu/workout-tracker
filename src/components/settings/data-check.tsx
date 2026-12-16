"use client";

// "Check data" — runs the full audit (records replayed from history,
// stale sessions, impossible values, duplicate names) only when asked.
// The result stays on the row; any issues list right below it.
import { LoaderCircle, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { ListRow, type ListIconTone } from "@/components/ui/list";
import { plural } from "@/lib/utils";
import { checkDataAction } from "@/server/actions/settings";
import type { IntegrityReport } from "@/server/services/integrity";

const spinner = (
  <span className="flex size-8 items-center justify-center rounded-lg bg-surface-2 text-fg-muted">
    <LoaderCircle className="size-4 animate-spin" aria-hidden />
  </span>
);

export function DataCheck() {
  const [report, setReport] = useState<IntegrityReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function check() {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await checkDataAction();
      if (result.ok) setReport(result.data);
      else setError(result.error);
    });
  }

  const failures = report?.issues.filter((issue) => issue.level === "fail").length ?? 0;
  const warnings = (report?.issues.length ?? 0) - failures;
  const tone: ListIconTone =
    failures > 0 ? "danger" : warnings > 0 ? "warning" : report ? "positive" : "neutral";

  let subtitle: React.ReactNode = "Verify records against history";
  if (pending) subtitle = "Checking… this takes a moment";
  else if (error) subtitle = <span className="text-danger">{error}</span>;
  else if (report && report.issues.length === 0)
    subtitle = <span className="text-success">All checks pass</span>;
  else if (report)
    subtitle = [failures > 0 && plural(failures, "problem"), warnings > 0 && plural(warnings, "warning")]
      .filter(Boolean)
      .join(" · ");

  return (
    <>
      <ListRow
        onClick={check}
        icon={pending ? undefined : report && report.issues.length > 0 ? ShieldAlert : ShieldCheck}
        leading={pending ? spinner : undefined}
        tone={tone}
        title={report && !pending ? "Check again" : "Check data"}
        subtitle={<span aria-live="polite">{subtitle}</span>}
        chevron={false}
      />
      {!pending && report && report.issues.length > 0 && (
        <ul className="space-y-2 border-t border-border px-4 py-3">
          {report.issues.map((issue, index) => (
            <li
              key={index}
              className={
                issue.level === "fail"
                  ? "text-[0.8125rem] leading-snug text-danger"
                  : "text-[0.8125rem] leading-snug text-warning"
              }
            >
              {issue.detail}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
