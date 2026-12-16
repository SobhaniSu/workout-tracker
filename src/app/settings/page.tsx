// Settings (v1.7, quiet lists): workouts tools, export and an on-request
// data check, and the account. The audit used to run on every visit; now
// the page only counts rows, and "Check data" runs the audit when asked.
import {
  ClipboardList,
  Download,
  FileJson,
  FileSpreadsheet,
  Globe,
  LogOut,
  Upload,
  UserRound,
} from "lucide-react";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { Mark } from "@/components/brand/mark";
import { DataCheck } from "@/components/settings/data-check";
import { ListGroup, ListRow, ListSection } from "@/components/ui/list";
import { PageHeader } from "@/components/ui/page-header";
import { plural } from "@/lib/utils";
import { APP_VERSION } from "@/lib/version";
import { signOutAction } from "@/server/actions/settings";
import { getDataCounts } from "@/server/services/integrity";
import { getUserTimeZone } from "@/server/timezone";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

const downloadIcon = <Download className="size-4 shrink-0 text-fg-subtle" aria-hidden />;

export default async function SettingsPage() {
  const [counts, session, timeZone] = await Promise.all([
    getDataCounts(),
    auth(),
    getUserTimeZone(),
  ]);
  const email = session?.user?.email ?? null;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Settings" />

      <ListSection title="Workouts">
        <ListGroup>
          <ListRow
            href="/templates"
            icon={ClipboardList}
            title="Templates"
            subtitle={counts.templates > 0 ? plural(counts.templates, "template") : "Reusable workout plans"}
          />
          <ListRow
            href="/import"
            icon={Upload}
            title="Import from Notes"
            subtitle="Paste or undo imports"
          />
        </ListGroup>
      </ListSection>

      <ListSection title="Your data">
        <ListGroup>
          <ListRow
            href="/api/export/json"
            download
            icon={FileJson}
            title="Download archive"
            subtitle="All your data, as JSON"
            trailing={downloadIcon}
          />
          <ListRow
            href="/api/export/csv"
            download
            icon={FileSpreadsheet}
            title="Download sets"
            subtitle="Every set, as CSV"
            trailing={downloadIcon}
          />
          <DataCheck />
        </ListGroup>
        <p className="mt-2 px-1 text-xs text-fg-subtle tabular-nums">
          {plural(counts.workouts, "workout")} · {plural(counts.sets, "set")} ·{" "}
          {plural(counts.exercises, "exercise")} · {plural(counts.records, "record")}
        </p>
      </ListSection>

      <ListSection title="Account">
        <ListGroup>
          {email && <ListRow icon={UserRound} title="Signed in" subtitle={email} />}
          <ListRow
            icon={Globe}
            title="Time zone"
            subtitle="From this device"
            trailing={
              <span className="shrink-0 text-[0.8125rem] text-fg-muted">
                {timeZone.replaceAll("_", " ")}
              </span>
            }
          />
          {email && (
            <form action={signOutAction}>
              <ListRow
                submit
                icon={LogOut}
                tone="danger"
                title={<span className="text-danger">Sign out</span>}
                chevron={false}
              />
            </form>
          )}
        </ListGroup>
      </ListSection>

      {/* Colophon, not an accent: phone only, since the desktop sidebar
          already carries the name and version. The favicon cut holds up at
          14 px; the lift stands the N on the text's baseline. */}
      <p className="flex items-center justify-center gap-1 text-xs text-fg-subtle md:hidden">
        <Mark size={14} cut="favicon" className="-translate-y-[8%]" />
        NITOR · {APP_VERSION}
      </p>
    </div>
  );
}
