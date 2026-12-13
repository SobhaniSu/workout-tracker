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

  it("treats umlauts and their two-letter spellings as equal", () => {
    const m = buildMatcher([
      { id: "bench", name: "Barbell Bench Press", aliases: [], synonyms: ["Bankdrücken"] },
    ]);
    expect(m("Bankdrücken")).toMatchObject({ exerciseId: "bench" });
    expect(m("Bankdruecken")).toMatchObject({ exerciseId: "bench" });
    expect(m("BANKDRÜCKEN")).toMatchObject({ exerciseId: "bench" });
  });

  it("treats English plurals as equal", () => {
    const m = buildMatcher([
      { id: "chin", name: "Chin-Up", aliases: [] },
      { id: "face", name: "Face Pull", aliases: [] },
      { id: "bench", name: "Barbell Bench Press", aliases: ["Bench Press"] },
    ]);
    expect(m("Chin Ups")).toMatchObject({ exerciseId: "chin" });
    expect(m("Face Pulls")).toMatchObject({ exerciseId: "face" });
    expect(m("bench press")).toMatchObject({ exerciseId: "bench" }); // "press" still works
  });

  it("lets stored (learned) aliases win over built-in synonyms", () => {
    const m = buildMatcher([
      { id: "front", name: "Front Squat", aliases: ["Kniebeuge"] },
      { id: "back", name: "Back Squat", aliases: [], synonyms: ["Kniebeuge"] },
    ]);
    expect(m("Kniebeuge")).toMatchObject({ exerciseId: "front" });
  });

  it("does not suggest a shorter name the raw name only contains", () => {
    const m = buildMatcher([
      { id: "pec", name: "Pec Deck", aliases: ["Butterfly"] },
      { id: "rear", name: "Rear Delt Fly", aliases: ["Reverse Fly"] },
    ]);
    const result = m("Reverse Butterfly");
    expect(result.exerciseId).toBeNull();
    expect(result.suggestion).toMatchObject({ id: "rear" });
  });

  it("suggests by shared words regardless of plurals, relative to both lengths", () => {
    const m = buildMatcher([
      { id: "cgbp", name: "Close-Grip Bench Press", aliases: [] },
      { id: "lat", name: "Lat Pulldown", aliases: [] },
    ]);
    expect(m("Close Grip Lat Pulldowns").suggestion).toMatchObject({ id: "lat" });
  });

  it("matches names that differ only in spacing or hyphens", () => {
    const tbar = buildMatcher([{ id: "tbar", name: "T-Bar Row", aliases: [] }]);
    expect(tbar("Tbar Row")).toMatchObject({ exerciseId: "tbar", via: "name" });
    expect(tbar("T Bar Row")).toMatchObject({ exerciseId: "tbar", via: "name" });
  });

  it("returns no suggestion for unrelated names", () => {
    const result = match("Schwimmen");
    expect(result.exerciseId).toBeNull();
    expect(result.suggestion).toBeNull();
  });
});
