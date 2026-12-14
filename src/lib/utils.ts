import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind classes with correct precedence. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "72.5" / "70" — null means bodyweight. */
export function formatWeight(weightKg: number | null): string {
  if (weightKg === null || weightKg === 0) return "BW";
  return Number.isInteger(weightKg) ? String(weightKg) : String(weightKg);
}

/** Seconds → "m:ss". */
export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** "6,240 kg" volume formatting. */
export function formatVolumeKg(volumeKg: number): string {
  return `${new Intl.NumberFormat("en-GB").format(Math.round(volumeKg))} kg`;
}

/** "1 exercise" / "3 exercises". */
const COUNT_FORMAT = new Intl.NumberFormat("en-GB");

/** "1 set", "9,878 sets". */
export function plural(count: number, noun: string): string {
  return `${COUNT_FORMAT.format(count)} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * Display labels for a list of set types: warm-ups "W", drop sets "D",
 * working sets numbered 1..n. Shared by the logger and the detail view.
 */
export function setTypeLabels(types: ("WARMUP" | "WORKING" | "DROPSET")[]): string[] {
  let n = 0;
  return types.map((type) =>
    type === "WARMUP" ? "W" : type === "DROPSET" ? "D" : String(++n),
  );
}
