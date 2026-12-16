import { describe, expect, it } from "vitest";
import { ARCHIVE_APP_ID, ARCHIVE_FORMAT, isSupportedArchiveMeta } from "./archive-format";

describe("archive identity", () => {
  it("keeps the original id and format so existing backups still restore", () => {
    expect(ARCHIVE_APP_ID).toBe("workout-tracker");
    expect(ARCHIVE_FORMAT).toBe(1);
  });
});

describe("isSupportedArchiveMeta", () => {
  it("accepts the header every export writes", () => {
    expect(
      isSupportedArchiveMeta({
        app: "workout-tracker",
        version: "2.0.0",
        format: 1,
        exportedAt: "2026-12-16T10:00:00.000Z",
      }),
    ).toBe(true);
  });

  it("accepts archives written by 1.x", () => {
    expect(isSupportedArchiveMeta({ app: "workout-tracker", version: "1.8.0", format: 1 })).toBe(true);
  });

  it("rejects another app id, including the new name", () => {
    expect(isSupportedArchiveMeta({ app: "nitor", format: 1 })).toBe(false);
    expect(isSupportedArchiveMeta({ app: "Workout Tracker", format: 1 })).toBe(false);
  });

  it("rejects other or missing formats", () => {
    expect(isSupportedArchiveMeta({ app: "workout-tracker", format: 2 })).toBe(false);
    expect(isSupportedArchiveMeta({ app: "workout-tracker", format: "1" })).toBe(false);
    expect(isSupportedArchiveMeta({ app: "workout-tracker" })).toBe(false);
  });

  it("rejects anything that isn't a header object", () => {
    expect(isSupportedArchiveMeta(undefined)).toBe(false);
    expect(isSupportedArchiveMeta(null)).toBe(false);
    expect(isSupportedArchiveMeta("workout-tracker")).toBe(false);
    expect(isSupportedArchiveMeta([])).toBe(false);
  });
});
