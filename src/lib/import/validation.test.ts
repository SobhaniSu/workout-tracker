import { describe, expect, it } from "vitest";
import type { ParsedWorkout } from "./types";
import { detectDuplicates, validateParsedWorkout } from "./validation";

const TODAY = "2026-07-08";

const workout = (overrides: Partial<ParsedWorkout>): ParsedWorkout => ({
  date: "2023-03-12",
  rawDate: "12.03.2023",
  name: null,
  location: null,
  durationMin: null,
  exercises: [
    {
      rawName: "Bench",
      notes: null,
      issues: [],
      sets: [{ type: "WORKING", weightKg: 80, reps: 8, raw: "80x8", lowConfidence: false }],
    },
  ],
  issues: [],
  ...overrides,
});

describe("validateParsedWorkout", () => {
  it("accepts a plausible workout", () => {
    expect(validateParsedWorkout(workout({}), TODAY)).toEqual([]);
  });

  it("flags unresolved, future, and ancient dates", () => {
    expect(validateParsedWorkout(workout({ date: null }), TODAY)[0]).toContain("date");
    expect(validateParsedWorkout(workout({ date: "2027-01-01" }), TODAY)[0]).toContain("future");
    expect(validateParsedWorkout(workout({ date: "1980-01-01" }), TODAY)[0]).toContain("implausible");
  });

  it("flags implausible weights and reps", () => {
    const heavy = workout({});
    heavy.exercises[0].sets[0].weightKg = 900;
    expect(validateParsedWorkout(heavy, TODAY).some((i) => i.includes("900"))).toBe(true);

    const many = workout({});
    many.exercises[0].sets[0].reps = 120;
    expect(validateParsedWorkout(many, TODAY).some((i) => i.includes("120"))).toBe(true);
  });

  it("flags workouts with no readable exercises", () => {
    expect(
      validateParsedWorkout(workout({ exercises: [] }), TODAY)[0],
    ).toContain("No exercises");
  });
});

describe("detectDuplicates", () => {
  it("marks workouts whose date already exists in the database", () => {
    const parsed = [workout({}), workout({ date: "2023-03-14" })];
    const { duplicateIndexes } = detectDuplicates(parsed, [
      { date: "2023-03-12", name: "Push" },
    ]);
    expect([...duplicateIndexes]).toEqual([0]);
  });

  it("flags same-date collisions inside one import without blocking them", () => {
    const parsed = [workout({}), workout({})];
    const { duplicateIndexes, intraDuplicateIndexes } = detectDuplicates(parsed, []);
    expect(duplicateIndexes.size).toBe(0);
    expect([...intraDuplicateIndexes]).toEqual([1]);
  });
});
