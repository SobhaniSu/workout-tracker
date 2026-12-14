import {
  ClipboardList,
  Download,
  FileJson,
  FileSpreadsheet,
  ShieldCheck,
  Upload,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { auth, signOut } from "@/auth";
import { Card } from "@/components/ui/card";
import { ListGroup, ListRow } from "@/components/ui/list";
import { PageHeader } from "@/components/ui/page-header";
import { plural } from "@/lib/utils";
import { APP_VERSION } from "@/lib/version";
import { runIntegrityChecks } from "@/server/services/integrity";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [integrity, session] = await Promise.all([runIntegrityChecks(), auth()]);

  return (
    <>
      <PageHeader title="Settings" description="Your data, your rules" />

      <ListGroup className="mb-4">
        <ListRow
          href="/templates"
          icon={ClipboardList}
          tone="accent"
          title="Templates"
          subtitle="Reusable workout plans"
        />
        <ListRow
          href="/import"
          icon={Upload}
          tone="accent"
          title="Import from Notes"
          subtitle="Paste workouts from Apple Notes"
        />
      </ListGroup>

      <div className="space-y-4">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <Download className="size-4 text-fg-muted" />
            Export and backup
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">
            Complete, portable copies of everything you’ve logged. The JSON
            archive holds workouts, templates, exercises, and aliases by name
            (re-importable); the CSV is one row per completed set for
            spreadsheets. Every export embeds an integrity report.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href="/api/export/json"
              className="inline-flex h-9 items-center gap-2 rounded-field bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover"
            >
              <FileJson className="size-4" />
              Download JSON archive
            </a>
            <a
              href="/api/export/csv"
              className="inline-flex h-9 items-center gap-2 rounded-field bg-surface-2 px-4 text-sm font-medium text-fg hover:bg-border"
            >
              <FileSpreadsheet className="size-4" />
              Download sets CSV
            </a>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <ShieldCheck
              className={
                integrity.ok ? "size-4 text-success" : "size-4 text-danger"
              }
            />
            Data health
          </h2>
          <p className="mt-1.5 text-sm text-fg-muted">
            {plural(integrity.counts.workouts, "workout")} ·{" "}
            {plural(integrity.counts.sets, "set")} ·{" "}
            {plural(integrity.counts.exercises, "exercise")} ·{" "}
            {integrity.counts.records} records ·{" "}
            {plural(integrity.counts.templates, "template")}
          </p>
          {integrity.issues.length === 0 ? (
            <p className="mt-2 text-sm text-success">
              All integrity checks pass.
            </p>
          ) : (
            <ul className="mt-2 space-y-1">
              {integrity.issues.map((issue, index) => (
                <li
                  key={index}
                  className={
                    issue.level === "fail"
                      ? "text-sm text-danger"
                      : "text-sm text-warning"
                  }
                >
                  {issue.detail}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-fg-subtle">
            Run <span className="font-mono">npm run db:check</span> for the
            full audit, including PR replay verification. Imports and sample
            data can be removed from the{" "}
            <Link href="/import" className="text-accent hover:text-accent-hover">
              Import page
            </Link>
            .
          </p>
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold tracking-tight">About</h2>
          <p className="mt-1.5 text-sm text-fg-muted">
            Workout Tracker v{APP_VERSION} · Next.js + Prisma (PostgreSQL)
          </p>
          {session?.user?.email && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-sm text-fg-subtle">
                Signed in as {session.user.email}
              </p>
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/signin" });
                }}
              >
                <button
                  type="submit"
                  className="rounded-field border border-border px-3 py-1.5 text-xs font-medium text-fg-muted hover:bg-surface-2 hover:text-fg"
                >
                  Sign out
                </button>
              </form>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
