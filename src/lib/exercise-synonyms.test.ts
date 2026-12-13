import { describe, expect, it } from "vitest";
import { BUILT_IN_SYNONYMS } from "./exercise-synonyms";
import { normalizeName, singularName } from "./import/matching";

describe("BUILT_IN_SYNONYMS", () => {
  const entries = Object.entries(BUILT_IN_SYNONYMS).flatMap(([name, synonyms]) =>
    synonyms.map((synonym) => ({ name, synonym })),
  );

  it("never maps one German name to two different exercises", () => {
    const owner = new Map<string, string>();
    for (const { name, synonym } of entries) {
      for (const key of [normalizeName(synonym), singularName(synonym)]) {
        const existing = owner.get(key);
        expect(existing === undefined || existing === name).toBe(true);
        owner.set(key, name);
      }
    }
  });

  it("never shadows a canonical library name", () => {
    const canonical = new Set(Object.keys(BUILT_IN_SYNONYMS).map(normalizeName));
    for (const { synonym } of entries) {
      expect(canonical.has(normalizeName(synonym))).toBe(false);
    }
  });

  it("leaves deliberately ambiguous German names to the user", () => {
    const all = new Set(entries.map((e) => normalizeName(e.synonym)));
    for (const ambiguous of ["Rudern", "Schulterdrücken", "Bizeps Curls", "Reverse Butterfly"]) {
      expect(all.has(normalizeName(ambiguous))).toBe(false);
    }
  });
});
