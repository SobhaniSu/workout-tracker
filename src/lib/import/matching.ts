// Exercise matching for imports: exact against names and aliases first
// (that's what the alias table is for), then a conservative fuzzy pass that
// only ever produces a *suggestion* — never an automatic match.

export type CatalogExercise = { id: string; name: string; aliases: string[] };

export type ExerciseMatch =
  | { exerciseId: string; via: "name" | "alias"; suggestion: null }
  | { exerciseId: null; via: null; suggestion: { id: string; name: string } | null };

export function normalizeName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[().,:\-–_/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenOverlap(a: string, b: string): number {
  const tokensA = new Set(a.split(" "));
  const tokensB = new Set(b.split(" "));
  let shared = 0;
  for (const token of tokensA) if (tokensB.has(token)) shared += 1;
  return shared / Math.max(tokensA.size, tokensB.size);
}

export function buildMatcher(catalog: CatalogExercise[]) {
  const exact = new Map<string, { id: string; via: "name" | "alias" }>();
  for (const exercise of catalog) {
    exact.set(normalizeName(exercise.name), { id: exercise.id, via: "name" });
  }
  for (const exercise of catalog) {
    for (const alias of exercise.aliases) {
      const key = normalizeName(alias);
      if (!exact.has(key)) exact.set(key, { id: exercise.id, via: "alias" });
    }
  }

  return function match(rawName: string): ExerciseMatch {
    const normalized = normalizeName(rawName);
    const hit = exact.get(normalized);
    if (hit) return { exerciseId: hit.id, via: hit.via, suggestion: null };

    let best: { id: string; name: string; score: number } | null = null;
    for (const exercise of catalog) {
      const candidates = [exercise.name, ...exercise.aliases].map(normalizeName);
      for (const candidate of candidates) {
        let score = 0;
        if (candidate.startsWith(normalized) || normalized.startsWith(candidate)) {
          score = 0.9;
        } else if (candidate.includes(normalized) || normalized.includes(candidate)) {
          score = 0.75;
        } else {
          score = tokenOverlap(normalized, candidate);
        }
        if (score >= 0.5 && (!best || score > best.score)) {
          best = { id: exercise.id, name: exercise.name, score };
        }
      }
    }
    return {
      exerciseId: null,
      via: null,
      suggestion: best ? { id: best.id, name: best.name } : null,
    };
  };
}
