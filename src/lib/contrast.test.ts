import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EMAIL } from "./brand/colors";

// Guards the NITOR palette: every ink × ground pair the UI actually uses
// must keep WCAG contrast — text 4.5:1, marks and borders 3:1. Grounds can
// be stacks (a tint over a surface), composited the way the browser does it.
// Tokens are read from globals.css, so changing a value re-runs the maths.

const css = readFileSync(fileURLToPath(new URL("../app/globals.css", import.meta.url)), "utf8");
const theme = css.slice(css.indexOf("@theme {"), css.indexOf("@theme inline"));

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16)) as RGB;
}

/** Solid tokens, plus `color-mix(in oklab, var(--color-x) N%, transparent)`
 *  tints, which are colour x at alpha N%. */
const solid = new Map<string, RGB>();
const tint = new Map<string, { base: string; alpha: number }>();
for (const [, name, value] of theme.matchAll(/--color-([\w-]+):\s*([^;]+);/g)) {
  const hex = value.match(/^#[0-9a-f]{6}$/i);
  const mix = value.match(/color-mix\(in oklab, var\(--color-([\w-]+)\) (\d+)%, transparent\)/);
  if (hex) solid.set(name, hexToRgb(hex[0]));
  else if (mix) tint.set(name, { base: mix[1], alpha: Number(mix[2]) / 100 });
}

/** A layer as Tailwind writes it: "surface-2", "surface-2/60", "accent-soft". */
function layer(spec: string): { rgb: RGB; alpha: number } {
  const [name, opacity] = spec.split("/");
  const factor = opacity ? Number(opacity) / 100 : 1;
  const t = tint.get(name);
  if (t) return { rgb: color(t.base), alpha: t.alpha * factor };
  return { rgb: color(name), alpha: factor };
}

function color(name: string): RGB {
  const rgb = solid.get(name);
  if (!rgb) throw new Error(`no solid token --color-${name}`);
  return rgb;
}

/** Composite layers bottom → top ("bg surface-2/60" = lava at 60% over basalt). */
function ground(stack: string): RGB {
  const [first, ...rest] = stack.split(" ");
  let out = color(first);
  for (const spec of rest) {
    const { rgb, alpha } = layer(spec);
    out = out.map((c, i) => Math.round(rgb[i] * alpha + c * (1 - alpha))) as RGB;
  }
  return out;
}

function luminance([r, g, b]: RGB): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(ink: string, stack: string): number {
  const a = luminance(ground(`${stack} ${ink}`));
  const b = luminance(ground(stack));
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5;
const NON_TEXT = 3;

// [ink, ground stack, minimum] — the pairs that exist in the UI.
const PAIRS: [string, string, number][] = [
  // Body text on the three grounds.
  ["fg", "bg", TEXT],
  ["fg", "surface", TEXT],
  ["fg", "surface-2", TEXT],
  ["fg-muted", "bg", TEXT],
  ["fg-muted", "surface", TEXT],
  ["fg-muted", "surface-2", TEXT],
  // fg-muted inside the translucent and tinted containers.
  ["fg-muted", "surface surface-2/60", TEXT],
  ["fg-muted", "bg surface-2/60", TEXT],
  ["fg-muted", "surface surface-2/50", TEXT],
  ["fg-muted", "surface surface-2/95", TEXT],
  // fg-subtle lives only directly on bg or surface.
  ["fg-subtle", "bg", TEXT],
  ["fg-subtle", "surface", TEXT],
  // Bronze as text (active tab, next target).
  ["accent", "bg", TEXT],
  ["accent", "surface", TEXT],
  ["accent", "surface-2", TEXT],
  // Ink on bronze: heroes, primary buttons, hover and pressed.
  ["on-accent", "accent", TEXT],
  ["on-accent", "accent-hover", TEXT],
  ["on-accent", "accent-pressed", TEXT],
  ["on-accent", "accent-strong", TEXT],
  ["on-accent-muted", "accent-strong", TEXT],
  ["on-accent-muted", "accent-hover", TEXT],
  // Selected chips: basalt on travertine.
  ["bg", "fg", TEXT],
  // Porphyry is a fill with travertine on it.
  ["on-record", "record", TEXT],
  // Semantic text on grounds and on their own tints.
  ["success", "bg", TEXT],
  ["success", "surface", TEXT],
  ["success", "surface surface-2", TEXT],
  ["success", "surface success-soft", TEXT],
  ["warning", "bg", TEXT],
  ["warning", "surface", TEXT],
  ["warning", "surface-2", TEXT],
  ["warning", "surface warning/10", TEXT],
  ["danger", "bg", TEXT],
  ["danger", "surface", TEXT],
  ["danger", "bg danger-soft", TEXT],
  ["danger", "surface danger-soft", TEXT],
  ["danger", "surface danger/10", TEXT],
  ["danger", "surface danger/15", TEXT],
  // Destructive menu items and the sync banner's Retry sit on lava and hover
  // to tufa (a cinnabar tint over lava would drop to 4.2:1).
  ["danger", "surface-2", TEXT],
  // The set editor's delete icon, on the row's edit panel.
  ["danger", "surface surface-2/60", NON_TEXT],
  ["danger", "surface surface-2/60 danger-soft", NON_TEXT],
  ["fg", "bg accent-soft", TEXT],
  // Marks: chart series, bars, input borders, the focus ring.
  ["chart-1", "bg", NON_TEXT],
  ["chart-1", "surface", NON_TEXT],
  ["chart-2", "bg", NON_TEXT],
  ["chart-2", "surface", NON_TEXT],
  ["fg-muted", "surface-2", NON_TEXT],
  // The focus ring sits 2px outside the control, over the ground.
  ["fg", "bg", NON_TEXT],
];

describe("NITOR palette contrast", () => {
  it.each(PAIRS)("%s on %s ≥ %s:1", (ink, stack, minimum) => {
    expect(contrast(ink, stack)).toBeGreaterThanOrEqual(minimum);
  });

  it("white on bronze would fail — the reason on-accent exists", () => {
    solid.set("white", [255, 255, 255]);
    expect(contrast("white", "accent")).toBeLessThan(TEXT);
  });

  it("porphyry can never be a text colour", () => {
    for (const stack of ["bg", "surface", "surface-2"]) {
      expect(contrast("record", stack)).toBeLessThan(NON_TEXT);
    }
  });
});

// The sign-in email is a light page with its own literals (lib/brand/colors).
function hexContrast(a: string, b: string): number {
  const [hi, lo] = [luminance(hexToRgb(a)), luminance(hexToRgb(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const EMAIL_PAIRS: [keyof typeof EMAIL, keyof typeof EMAIL, number][] = [
  ["ink", "card", TEXT],
  ["muted", "card", TEXT],
  ["muted", "page", TEXT],
  ["buttonText", "button", TEXT],
  // The button against the card it sits on.
  ["button", "card", NON_TEXT],
];

describe("sign-in email contrast", () => {
  it.each(EMAIL_PAIRS)("%s on %s ≥ %s:1", (ink, ground, minimum) => {
    expect(hexContrast(EMAIL[ink], EMAIL[ground])).toBeGreaterThanOrEqual(minimum);
  });
});
