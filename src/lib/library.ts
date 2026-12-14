// The exercise library, "yours first": what you've trained lately, then
// what you've done before (most recent first), then the rest of the library.

export const RECENT_DAYS = 28;
const DAY_MS = 24 * 60 * 60 * 1000;

export type LibraryGroup = "recent" | "earlier" | "new";

export function libraryGroup(lastDate: Date | null, now: Date): LibraryGroup {
  if (!lastDate) return "new";
  return now.getTime() - lastDate.getTime() <= RECENT_DAYS * DAY_MS ? "recent" : "earlier";
}

/**
 * Splits exercises into the three sections. Recent and earlier are ordered
 * by last session (newest first, ties by name); never-done ones A–Z.
 */
export function groupLibrary<T extends { name: string; lastDate: Date | null }>(
  items: T[],
  now: Date,
): Record<LibraryGroup, T[]> {
  const groups: Record<LibraryGroup, T[]> = { recent: [], earlier: [], new: [] };
  for (const item of items) groups[libraryGroup(item.lastDate, now)].push(item);
  const byLast = (a: T, b: T) =>
    (b.lastDate?.getTime() ?? 0) - (a.lastDate?.getTime() ?? 0) || a.name.localeCompare(b.name);
  groups.recent.sort(byLast);
  groups.earlier.sort(byLast);
  groups.new.sort((a, b) => a.name.localeCompare(b.name));
  return groups;
}
