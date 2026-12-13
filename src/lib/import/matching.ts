// Exercise matching for imports: exact against names and aliases first
// (that's what the alias table is for), then a conservative fuzzy pass that
// only ever produces a *suggestion* — never an automatic match.
//
// "Exact" is tolerant of how people write the same name: case, punctuation,
// German umlauts vs their two-letter spellings (ü = ue), spacing and hyphens
// (Tbar Row = T-Bar Row), and English plurals (Chin Ups = Chin-Up).

export type CatalogExercise = {
  id: string;
  name: string;
  /** Stored aliases, including ones learned from earlier imports. */
  aliases: string[];
  /** Built-in synonyms (lib/exercise-synonyms.ts); lowest precedence. */
  synonyms?: string[];
};

export type ExerciseMatch =
  | { exerciseId: string; via: "name" | "alias"; suggestion: null }
  | { exerciseId: null; via: null; suggestion: { id: string; name: string } | null };

export function normalizeName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/[().,:\-–_/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Spacing-insensitive key: "Tbar Row", "T-Bar Row" and "T Bar Row" agree. */
export function compactName(raw: string): string {
  return normalizeName(raw).replace(/\s+/g, "");
}

const singularWord = (word: string) =>
  word.length >= 3 && word.endsWith("s") ? word.slice(0, -1) : word;

/**
 * Plural-tolerant key: drops a trailing "s" from each word before
 * compacting, so "Chin Ups" = "Chin-Up" and "Face Pulls" = "Face Pull".
 * Applied to both sides, so words that genuinely end in "s" ("press")
 * still compare equal to themselves.
 */
export function singularName(raw: string): string {
  return normalizeName(raw).split(" ").map(singularWord).join("");
}

function tokens(text: string): Set<string> {
  return new Set(text.split(" ").filter(Boolean).map(singularWord));
}

/** Words that describe a variant (grip, equipment, side), not the exercise. */
const VARIANT_WORDS = new Set([
  "close", "wide", "narrow", "neutral", "grip", "one", "arm", "single",
  "db", "dumbbell", "kh", "kurzhantel", "bb", "lh", "barbell", "langhantel",
  "cable", "kabel", "machine", "maschine", "smith",
]);

function meaningfulWords(text: string): number {
  return [...tokens(text)].filter((word) => !VARIANT_WORDS.has(word)).length || 1;
}

/**
 * Dice similarity of the word sets (plural-insensitive): shared words count
 * against both names' lengths, so "Close Grip Lat Pulldowns" is closer to
 * "Lat Pulldown" (2 of 4 + 2) than to "Close-Grip Bench Press" (2 of 4 + 4).
 */
function tokenOverlap(a: string, b: string): number {
  const tokensA = tokens(a);
  const tokensB = tokens(b);
  let shared = 0;
  for (const token of tokensA) if (tokensB.has(token)) shared += 1;
  return (2 * shared) / (tokensA.size + tokensB.size);
}

type Hit = { id: string; via: "name" | "alias" };

export function buildMatcher(catalog: CatalogExercise[]) {
  const keyFns = [normalizeName, compactName, singularName];
  const maps = keyFns.map(() => new Map<string, Hit>());
  const index = (value: string, hit: Hit) => {
    keyFns.forEach((keyFn, i) => {
      const key = keyFn(value);
      if (key && !maps[i].has(key)) maps[i].set(key, hit);
    });
  };
  // Precedence on key collisions: names, then stored (incl. learned)
  // aliases, then built-in synonyms.
  for (const exercise of catalog) index(exercise.name, { id: exercise.id, via: "name" });
  for (const exercise of catalog) {
    for (const alias of exercise.aliases) index(alias, { id: exercise.id, via: "alias" });
  }
  for (const exercise of catalog) {
    for (const synonym of exercise.synonyms ?? []) {
      index(synonym, { id: exercise.id, via: "alias" });
    }
  }

  return function match(rawName: string): ExerciseMatch {
    for (let i = 0; i < keyFns.length; i++) {
      const hit = maps[i].get(keyFns[i](rawName));
      if (hit) return { exerciseId: hit.id, via: hit.via, suggestion: null };
    }

    const normalized = normalizeName(rawName);
    let best: { id: string; name: string; score: number } | null = null;
    for (const exercise of catalog) {
      const candidates = [exercise.name, ...exercise.aliases, ...(exercise.synonyms ?? [])].map(
        normalizeName,
      );
      for (const candidate of candidates) {
        let score: number;
        if (candidate.startsWith(normalized) || normalized.startsWith(candidate)) {
          score = 0.9;
        } else if (candidate.includes(normalized) || normalized.includes(candidate)) {
          // Containment counts less when the longer name has extra words:
          // "Reverse Butterfly" contains "Butterfly" (Pec Deck), but the
          // extra "Reverse" is exactly what makes it a different exercise.
          // Grip/equipment words only describe a variant and don't count:
          // "Close Grip Lat Pulldowns" is still a Lat Pulldown.
          const a = meaningfulWords(candidate);
          const b = meaningfulWords(normalized);
          score = 0.75 * (Math.min(a, b) / Math.max(a, b));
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
