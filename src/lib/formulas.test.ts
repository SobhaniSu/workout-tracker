import { describe, expect, it } from "vitest";
import { epleyOneRepMax, roundToIncrement, setVolumeKg } from "./formulas";

describe("epleyOneRepMax", () => {
  it("returns the weight itself for a single rep", () => {
    expect(epleyOneRepMax(100, 1)).toBe(100);
  });

  it("estimates 1RM for multiple reps", () => {
    expect(epleyOneRepMax(100, 5)).toBeCloseTo(116.67, 2);
    expect(epleyOneRepMax(80, 10)).toBeCloseTo(106.67, 2);
  });

  it("guards against invalid input", () => {
    expect(epleyOneRepMax(100, 0)).toBe(0);
    expect(epleyOneRepMax(-5, 5)).toBe(0);
  });
});

describe("setVolumeKg", () => {
  it("multiplies weight by reps", () => {
    expect(setVolumeKg(80, 8)).toBe(640);
  });

  it("treats bodyweight sets as zero external load", () => {
    expect(setVolumeKg(null, 12)).toBe(0);
  });

  it("returns zero for non-positive reps", () => {
    expect(setVolumeKg(80, 0)).toBe(0);
  });
});

describe("roundToIncrement", () => {
  it("rounds to 2.5 kg by default", () => {
    expect(roundToIncrement(81.2)).toBe(80);
    expect(roundToIncrement(81.3)).toBe(82.5);
  });

  it("supports custom increments", () => {
    expect(roundToIncrement(41.1, 1.25)).toBe(41.25);
  });

  it("ignores non-positive increments", () => {
    expect(roundToIncrement(81.2, 0)).toBe(81.2);
  });
});
