// Learned aliases: when an import maps an unrecognized name ("Bankdrücken")
// to a library exercise, that mapping is saved as an alias so the next
// import matches it automatically. The importer gets better with every run.
import { normalizeName } from "./matching";

export type NameChoice = {
  rawName: string;
  /** How the server matched the name at preview time (null = no exact match). */
  matchedVia: "name" | "alias" | null;
  /** The library exercise the user mapped it to, or null for create/skip. */
  exerciseId: string | null;
};

/**
 * Aliases worth saving: only names the matcher did not already recognize
 * exactly, mapped to an existing exercise. Names it did recognize need no
 * alias, and remapping a recognized name would create a conflicting one.
 */
export function aliasesToLearn(
  choices: NameChoice[],
): { alias: string; exerciseId: string }[] {
  const seen = new Set<string>();
  const learned: { alias: string; exerciseId: string }[] = [];
  for (const choice of choices) {
    if (choice.matchedVia !== null || choice.exerciseId === null) continue;
    const alias = choice.rawName.trim().replace(/\s+/g, " ");
    const key = normalizeName(alias);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    learned.push({ alias, exerciseId: choice.exerciseId });
  }
  return learned;
}
