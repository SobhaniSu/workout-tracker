import { describe, expect, it } from "vitest";
import {
  parseDateLine,
  parseNotesText,
  parseSetsLine,
  splitJoinedReps,
} from "./notes-parser";

describe("splitJoinedReps", () => {
  it("splits uniquely readable runs with certainty", () => {
    expect(splitJoinedReps("101010")).toEqual({ reps: [10, 10, 10], ambiguous: false });
    expect(splitJoinedReps("888")).toEqual({ reps: [8, 8, 8], ambiguous: false });
    expect(splitJoinedReps("8765")).toEqual({ reps: [8, 7, 6, 5], ambiguous: false });
    expect(splitJoinedReps("88")).toEqual({ reps: [8, 8], ambiguous: false });
  });

  it("prefers uniform, typical splits and flags them as ambiguous", () => {
    // [12,12] vs [1,2,1,2]: both uniform, only [12,12] is a typical rep range.
    expect(splitJoinedReps("1212")).toEqual({ reps: [12, 12], ambiguous: true });
    // [12,10,8,6] vs [1,2,10,8,6]: neither uniform; the typical one wins.
    expect(splitJoinedReps("121086")).toEqual({ reps: [12, 10, 8, 6], ambiguous: true });
  });

  it("rejects runs that can't be valid reps", () => {
    expect(splitJoinedReps("1000")).toBeNull(); // zeros can't stand alone
    expect(splitJoinedReps("9")).toBeNull(); // a single digit is not a run
    expect(splitJoinedReps("99999999999999")).toBeNull(); // too long
  });
});

const NOW = new Date(2026, 6, 8); // 8 Jul 2026
const ctx = { now: NOW, lastYear: null };

describe("parseDateLine", () => {
  it("reads European numeric dates", () => {
    expect(parseDateLine("12.03.2023", ctx)).toBe("2023-03-12");
    expect(parseDateLine("12/3/23", ctx)).toBe("2023-03-12");
    expect(parseDateLine("2023-03-12", ctx)).toBe("2023-03-12");
  });

  it("reads German and English month names", () => {
    expect(parseDateLine("12. März 2023", ctx)).toBe("2023-03-12");
    expect(parseDateLine("3 Okt 2022", ctx)).toBe("2022-10-03");
    expect(parseDateLine("March 12, 2023", ctx)).toBe("2023-03-12");
    expect(parseDateLine("12 March 2023", ctx)).toBe("2023-03-12");
  });

  it("strips weekday prefixes", () => {
    expect(parseDateLine("Montag, 12.03.2023", ctx)).toBe("2023-03-12");
    expect(parseDateLine("Fri 12.03.2023", ctx)).toBe("2023-03-12");
  });

  it("infers missing years from context and never lands in the future", () => {
    expect(parseDateLine("12.03.", { now: NOW, lastYear: 2023 })).toBe("2023-03-12");
    // 8 Dec would be in the future for Jul 2026 → previous year.
    expect(parseDateLine("08.12.", { now: NOW, lastYear: null })).toBe("2025-12-08");
    expect(parseDateLine("01.03.", { now: NOW, lastYear: null })).toBe("2026-03-01");
  });

  it("rejects non-dates and impossible dates", () => {
    expect(parseDateLine("Bench Press", ctx)).toBeNull();
    expect(parseDateLine("30.02.2023", ctx)).toBeNull();
    expect(parseDateLine("80x8", ctx)).toBeNull();
  });
});

describe("parseSetsLine", () => {
  it("parses weight-first pair sequences", () => {
    const sets = parseSetsLine("80x8 80x8 77,5x6")!;
    expect(sets).toHaveLength(3);
    expect(sets[2]).toMatchObject({ weightKg: 77.5, reps: 6 });
  });

  it("parses NxM at weight", () => {
    const sets = parseSetsLine("3x8 @ 80kg")!;
    expect(sets).toHaveLength(3);
    expect(sets.every((s) => s.weightKg === 80 && s.reps === 8)).toBe(true);
    expect(parseSetsLine("3x8 mit 82,5")![0].weightKg).toBe(82.5);
  });

  it("parses weight then rep counts", () => {
    expect(parseSetsLine("80 kg 3x8")).toHaveLength(3);
    expect(parseSetsLine("100kg: 5x5")).toHaveLength(5);
    expect(parseSetsLine("3x8 80kg")![0]).toMatchObject({ weightKg: 80, reps: 8 });
  });

  it("parses rep lists at a weight", () => {
    const sets = parseSetsLine("80 kg 8/8/7")!;
    expect(sets.map((s) => s.reps)).toEqual([8, 8, 7]);
    expect(parseSetsLine("8, 8, 7 @ 80")!.map((s) => s.reps)).toEqual([8, 8, 7]);
  });

  it("treats decimal commas as plate fractions, not separators", () => {
    expect(parseSetsLine("82,5x8")![0]).toMatchObject({ weightKg: 82.5, reps: 8 });
    expect(parseSetsLine("12/10/8")!.map((s) => s.reps)).toEqual([12, 10, 8]);
  });

  it("reads small AxB as bodyweight sets×reps and large as weight×reps", () => {
    const bodyweight = parseSetsLine("3x10")!;
    expect(bodyweight).toHaveLength(3);
    expect(bodyweight[0]).toMatchObject({ weightKg: null, reps: 10 });

    const weighted = parseSetsLine("80x8")!;
    expect(weighted).toHaveLength(1);
    expect(weighted[0]).toMatchObject({ weightKg: 80, reps: 8 });
  });

  it("flags the ambiguous zone as low confidence", () => {
    expect(parseSetsLine("10x10")![0].lowConfidence).toBe(true);
    expect(parseSetsLine("80x8")![0].lowConfidence).toBe(false);
  });

  it("reads a number after the weight as one set, a digit run as joined reps", () => {
    expect(parseSetsLine("100 kg 12")!.map((s) => s.reps)).toEqual([12]);
    expect(parseSetsLine("100 kg 101010")!.map((s) => s.reps)).toEqual([10, 10, 10]);
    expect(parseSetsLine("82,5kg 1086")!.map((s) => `${s.weightKg}x${s.reps}`)).toEqual([
      "82.5x10",
      "82.5x8",
      "82.5x6",
    ]);
  });

  it("parses warm-up prefixes", () => {
    const sets = parseSetsLine("w: 40x12")!;
    expect(sets[0].type).toBe("WARMUP");
  });

  it("returns null for prose", () => {
    expect(parseSetsLine("felt strong today")).toBeNull();
    expect(parseSetsLine("Bench Press")).toBeNull();
  });
});

describe("parseNotesText", () => {
  const SAMPLE = `12.03.2023
Push
Bench Press
80x8 80x8 77,5x6
OHP: 40 kg 8/8/7

Mittwoch, 15.03.2023
Pull
Lat Pulldown
3x10 @ 55kg
random scribble 999???

16.03.
Klimmzüge
3x8
`;

  it("splits workouts on date lines and attaches exercises", () => {
    const result = parseNotesText(SAMPLE, { now: NOW });
    expect(result.workouts).toHaveLength(3);
    const [first, second, third] = result.workouts;

    expect(first).toMatchObject({ date: "2023-03-12", name: "Push" });
    expect(first.exercises.map((e) => e.rawName)).toEqual(["Bench Press", "OHP"]);
    expect(first.exercises[0].sets).toHaveLength(3);
    expect(first.exercises[1].sets.map((s) => s.reps)).toEqual([8, 8, 7]);

    expect(second.date).toBe("2023-03-15");
    expect(second.exercises[0].sets[0]).toMatchObject({ weightKg: 55, reps: 10 });

    // Year inferred from the previous workout.
    expect(third.date).toBe("2023-03-16");
    expect(third.exercises[0].sets[0]).toMatchObject({ weightKg: null, reps: 8 });
  });

  it("isolates unreadable lines instead of guessing", () => {
    const result = parseNotesText(SAMPLE, { now: NOW });
    const second = result.workouts[1];
    expect(second.exercises[0].issues.some((i) => i.includes("random scribble"))).toBe(true);
    expect(result.unmatchedLines.some((l) => l.text.includes("random scribble"))).toBe(true);
  });

  it("collects content before the first date as unmatched", () => {
    const result = parseNotesText("hello\n80x8\n12.03.2023\nBench\n80x8", { now: NOW });
    expect(result.unmatchedLines.map((l) => l.text)).toEqual(["hello", "80x8"]);
    expect(result.workouts).toHaveLength(1);
  });

  it("drops exercises that never got sets, with an issue", () => {
    const result = parseNotesText(
      "12.03.2023\nPush\nBench Press\nnotes about life became a paragraph here",
      { now: NOW },
    );
    expect(result.workouts[0].name).toBe("Push");
    expect(result.workouts[0].exercises).toHaveLength(0);
    expect(
      result.workouts[0].issues.some((i) => i.includes("Bench Press")),
    ).toBe(true);
  });

  it("reads a lone exercise directly after the date via lookahead", () => {
    const result = parseNotesText("16.03.2023\nKlimmzüge\n3x8", { now: NOW });
    expect(result.workouts[0].name).toBeNull();
    expect(result.workouts[0].exercises[0].rawName).toBe("Klimmzüge");
  });

  it("handles inline name-and-sets lines", () => {
    const result = parseNotesText("12.03.2023\nBench 80x8 80x8", { now: NOW });
    expect(result.workouts[0].exercises[0]).toMatchObject({ rawName: "Bench" });
    expect(result.workouts[0].exercises[0].sets).toHaveLength(2);
  });
});
