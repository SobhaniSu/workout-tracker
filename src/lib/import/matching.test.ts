import { describe, expect, it } from "vitest";
import { buildMatcher, normalizeName } from "./matching";

const CATALOG = [
  { id: "bench", name: "Barbell Bench Press", aliases: ["Bench Press", "Flat Bench Press"] },
  { id: "ohp", name: "Overhead Press", aliases: ["OHP", "Military Press"] },
  { id: "row", name: "Barbell Row", aliases: ["Bent-Over Row"] },
];

describe("normalizeName", () => {
  it("strips punctuation, case, and umlaut-ß differences", () => {
    expect(normalizeName("Bench-Press:")).toBe("bench press");
    expect(normalizeName("Kreuzheben (schwer)")).toBe("kreuzheben schwer");
    expect(normalizeName("Straße")).toBe("strasse");
  });
});

describe("buildMatcher", () => {
  const match = buildMatcher(CATALOG);

  it("matches exact names and aliases case-insensitively", () => {
    expect(match("barbell bench press")).toMatchObject({ exerciseId: "bench", via: "name" });
    expect(match("ohp")).toMatchObject({ exerciseId: "ohp", via: "alias" });
    expect(match("Bent-over Row")).toMatchObject({ exerciseId: "row", via: "alias" });
  });

  it("suggests but never auto-matches fuzzy candidates", () => {
    const result = match("Bench");
    expect(result.exerciseId).toBeNull();
    expect(result.suggestion).toMatchObject({ id: "bench" });
  });

  it("suggests on token overlap", () => {
    const result = match("Press Overhead");
    expect(result.exerciseId).toBeNull();
    expect(result.suggestion).toMatchObject({ id: "ohp" });
  });

  it("returns no suggestion for unrelated names", () => {
    const result = match("Schwimmen");
    expect(result.exerciseId).toBeNull();
    expect(result.suggestion).toBeNull();
  });
});
