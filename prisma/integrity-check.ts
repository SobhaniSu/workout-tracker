// Data integrity audit CLI: `npm run db:check`.
// Exit code 1 on any FAIL-level issue so it can gate scripts/CI.
import { prisma } from "../src/lib/prisma";
import { runIntegrityChecks } from "../src/server/services/integrity";
import { runAsSystem } from "../src/server/services/user";

async function main() {
  // Issue dates in this machine's zone — the CLI runs where the user is.
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const report = await runAsSystem(() => runIntegrityChecks(timeZone));
  const { counts } = report;
  console.log(
    `Integrity check @ ${report.checkedAt}\n` +
      `  ${counts.workouts} workouts · ${counts.sets} sets · ${counts.exercises} exercises · ` +
      `${counts.records} records · ${counts.templates} templates\n`,
  );
  if (report.issues.length === 0) {
    console.log("  ✓ All checks passed — no issues found.");
  } else {
    for (const issue of report.issues) {
      console.log(
        `  ${issue.level === "fail" ? "✗ FAIL" : "⚠ warn"}  [${issue.check}] ${issue.detail}`,
      );
    }
    console.log(
      `\n  ${report.ok ? "No failures (warnings only)." : "FAILURES found — investigate before trusting analytics."}`,
    );
  }
  process.exitCode = report.ok ? 0 : 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
