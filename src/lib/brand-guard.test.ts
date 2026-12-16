import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Source-level guard for the NITOR rules that no type checker sees: colours
// flow through tokens, text on bronze is basalt, nothing bounces, and the
// faint text tier never sits on a raised or tinted ground. See
// docs/brand/README.md and ARCHITECTURE.md ("Visual system").

const SRC = fileURLToPath(new URL("..", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
  });
}

const FILES = sourceFiles(SRC).map((path) => ({
  path: relative(SRC, path),
  lines: readFileSync(path, "utf8").split("\n"),
}));

/** Every `file:line` whose text matches the pattern. */
function offenders(pattern: RegExp, allow: (path: string) => boolean = () => false): string[] {
  return FILES.filter((file) => !allow(file.path)).flatMap((file) =>
    file.lines.flatMap((line, index) => (pattern.test(line) ? [`${file.path}:${index + 1}`] : [])),
  );
}

describe("NITOR brand guard", () => {
  it("finds the source files", () => {
    expect(FILES.length).toBeGreaterThan(50);
  });

  it("uses no raw white or black — basalt ink on bronze, basalt scrims", () => {
    expect(offenders(/\b(text|bg|border|fill|stroke)-(white|black)\b/)).toEqual([]);
  });

  it("keeps hex colours out of components (tokens only)", () => {
    // lib/brand/ holds the literals CSS can't reach (manifest, theme-color,
    // icons, the email); everything else reads them from there.
    const allow = (path: string) => path.startsWith("lib/brand/");
    expect(offenders(/["'`(\s:]#[0-9a-fA-F]{6}\b|["'`(\s:]#[0-9a-fA-F]{3}\b/, allow)).toEqual([]);
  });

  it("never springs or bounces (src/lib/motion.ts is the one curve)", () => {
    expect(offenders(/\bbounce\s*:|type:\s*["']spring["']/)).toEqual([]);
  });

  it("marks records with the rise, never trophies or streak flames", () => {
    expect(offenders(/\b(Trophy|Flame)\b/)).toEqual([]);
  });

  it("never uses porphyry as a text or icon colour", () => {
    expect(offenders(/\btext-record\b/)).toEqual([]);
  });

  it("keeps translucent focus rings out (they fall under 3:1)", () => {
    expect(offenders(/\b(ring|outline)-accent\b|\bring-[\w-]+\/\d+/)).toEqual([]);
  });

  it("keeps text inks solid (a translucent ink escapes the contrast tests)", () => {
    // text-sm/6 style size/line-height shorthands are fine; colours are not.
    expect(offenders(/\btext-(?!(xs|sm|base|lg|\d?xl)\/)[a-z][\w-]*\/\d+/)).toEqual([]);
  });

  it("keeps fg-subtle off raised, translucent and tinted grounds", () => {
    expect(
      offenders(/text-fg-subtle.*\b(bg-surface-2|bg-[\w-]+\/\d+|bg-[\w-]+-soft)\b|\b(bg-surface-2|bg-[\w-]+\/\d+|bg-[\w-]+-soft)\b.*text-fg-subtle/),
    ).toEqual([]);
  });
});
