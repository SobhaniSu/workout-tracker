// Ranked exercise search over names and aliases. Shared by the in-workout
// picker and the library browser so "ohp" behaves identically everywhere.

export type Searchable = { name: string; aliases: string[] };

export type SearchMatch<T extends Searchable> = {
  exercise: T;
  rank: number;
  viaAlias: string | null;
};

export function searchExercises<T extends Searchable>(
  items: T[],
  query: string,
): SearchMatch<T>[] {
  const q = query.trim().toLowerCase();
  const matches: SearchMatch<T>[] = [];
  for (const exercise of items) {
    const name = exercise.name.toLowerCase();
    let rank: number | null = null;
    let viaAlias: string | null = null;
    if (name.startsWith(q)) rank = 0;
    else if (name.includes(q)) rank = 1;
    else {
      const alias = exercise.aliases.find((a) => a.toLowerCase().includes(q));
      if (alias) {
        rank = alias.toLowerCase().startsWith(q) ? 2 : 3;
        viaAlias = alias;
      }
    }
    if (rank !== null) matches.push({ exercise, rank, viaAlias });
  }
  return matches.sort(
    (a, b) => a.rank - b.rank || a.exercise.name.localeCompare(b.exercise.name),
  );
}
