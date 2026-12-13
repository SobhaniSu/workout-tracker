import { describe, expect, it } from "vitest";
import { splitWorkoutTitle } from "./workout-title";

describe("splitWorkoutTitle", () => {
  it("splits the workout name from a trailing location", () => {
    expect(splitWorkoutTitle("Legs Osaka")).toEqual({ name: "Legs", location: "Osaka" });
    expect(splitWorkoutTitle("Shoulder Arms Odawara")).toEqual({
      name: "Shoulder Arms",
      location: "Odawara",
    });
    expect(splitWorkoutTitle("Beine McFit Altona")).toEqual({
      name: "Beine",
      location: "McFit Altona",
    });
    expect(splitWorkoutTitle("Push A Kyoto")).toEqual({ name: "Push A", location: "Kyoto" });
    expect(splitWorkoutTitle("Brust & Rücken Hamburg")).toEqual({
      name: "Brust & Rücken",
      location: "Hamburg",
    });
  });

  it("drops location prefixes", () => {
    expect(splitWorkoutTitle("Push @ McFit")).toEqual({ name: "Push", location: "McFit" });
    expect(splitWorkoutTitle("Pull @McFit")).toEqual({ name: "Pull", location: "McFit" });
    expect(splitWorkoutTitle("Legs in Kyoto")).toEqual({ name: "Legs", location: "Kyoto" });
  });

  it("keeps titles without a location whole", () => {
    expect(splitWorkoutTitle("Push")).toEqual({ name: "Push", location: null });
    expect(splitWorkoutTitle("Upper Body")).toEqual({ name: "Upper Body", location: null });
    expect(splitWorkoutTitle("Oberkörper")).toEqual({ name: "Oberkörper", location: null });
  });

  it("never cuts a title that doesn't start with training vocabulary", () => {
    expect(splitWorkoutTitle("Strand Session")).toEqual({
      name: "Strand Session",
      location: null,
    });
  });

  it("handles an empty title", () => {
    expect(splitWorkoutTitle("  ")).toEqual({ name: null, location: null });
  });
});
