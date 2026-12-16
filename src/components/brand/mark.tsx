import { createLucideIcon } from "lucide-react";
import { markPath, type MarkCut } from "@/lib/brand/mark";
import { cn } from "@/lib/utils";

/**
 * The I longa as inline SVG, in currentColor. In the UI the master drawing
 * reads well down to ~20 px on retina screens. The heavier icon cut is for
 * the generated app icons (scripts/generate-icons.ts); the favicon cut draws
 * the 16/32/48 px favicon and the 14 px Settings colophon.
 */
export function Mark({
  size = 24,
  cut = "master",
  label,
  className,
}: {
  size?: number;
  cut?: MarkCut;
  /** Accessible name; without one the mark is decorative. */
  label?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      fill="currentColor"
      className={cn("shrink-0", className)}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <path d={markPath(cut)} />
    </svg>
  );
}

/**
 * NITOR in display capitals. The I is the I longa: it rises above the cap
 * line, as the mark's right stem does. Use at most once per screen.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span aria-label="NITOR" role="img" className={cn("wordmark inline-flex items-baseline", className)}>
      <span aria-hidden>N</span>
      {/* As drawn on the approved boards: 1.33× tall, pivoting on the
          baseline. A line height of 1 puts Marcellus's baseline at 85% of
          the box whatever the surrounding leading, so the foot stays put. */}
      <span aria-hidden className="inline-block origin-[50%_85%] scale-y-[1.33] leading-none">
        I
      </span>
      <span aria-hidden>TOR</span>
    </span>
  );
}

/**
 * The record glyph: a bare rise — a short stroke at the old level and a
 * taller one beside it, the I longa's idea (one letter standing above its
 * neighbours) without drawing the N. Lucide-shaped so it fits ListRow's
 * `icon` and sizes like the other icons.
 */
export const RecordRise = createLucideIcon("record-rise", [
  ["path", { d: "M8 20v-7", key: "level" }],
  ["path", { d: "M16 20V4", key: "rise" }],
]);
