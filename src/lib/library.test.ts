import { describe, expect, it } from "vitest";
import { formatSet } from "./compare";
import { formatCompactDate } from "./dates";
import { groupLibrary, libraryGroup } from "./library";

const now = new Date("2026-12-14T10:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

describe("libraryGroup", () => {
  it("counts the last 28 days as recent", () => {
    expect(libraryGroup(daysAgo(0), now)).toBe("recent");
    expect(libraryGroup(daysAgo(28), now)).toBe("recent");
    expect(libraryGroup(daysAgo(29), now)).toBe("earlier");
    expect(libraryGroup(null, now)).toBe("new");
  });
});

describe("groupLibrary", () => {
  it("orders by last session, never-done A–Z", () => {
    const groups = groupLibrary(
      [
        { name: "Squat", lastDate: daysAgo(10) },
        { name: "Bench", lastDate: daysAgo(1) },
        { name: "Deadlift", lastDate: daysAgo(400) },
        { name: "Row", lastDate: daysAgo(40) },
        { name: "Zercher", lastDate: null },
        { name: "Arnold Press", lastDate: null },
      ],
      now,
    );
    expect(groups.recent.map((e) => e.name)).toEqual(["Bench", "Squat"]);
    expect(groups.earlier.map((e) => e.name)).toEqual(["Row", "Deadlift"]);
    expect(groups.new.map((e) => e.name)).toEqual(["Arnold Press", "Zercher"]);
  });

  it("breaks ties by name", () => {
    const same = daysAgo(2);
    const groups = groupLibrary(
      [
        { name: "Pec Deck", lastDate: same },
        { name: "Dip", lastDate: same },
      ],
      now,
    );
    expect(groups.recent.map((e) => e.name)).toEqual(["Dip", "Pec Deck"]);
  });
});

describe("formatCompactDate", () => {
  it("shows day and month this year, month and year before", () => {
    expect(formatCompactDate(new Date("2026-10-03T12:00:00Z"), now, "Asia/Shanghai")).toBe("3 Oct");
    expect(formatCompactDate(new Date("2025-10-03T12:00:00Z"), now, "Asia/Shanghai")).toBe("Oct 2025");
  });

  it("uses the user's calendar", () => {
    // 31 Dec 2025 20:00 UTC is already 1 Jan 2026 in Shanghai.
    expect(formatCompactDate(new Date("2025-12-31T20:00:00Z"), now, "Asia/Shanghai")).toBe("1 Jan");
    expect(formatCompactDate(new Date("2025-12-31T20:00:00Z"), now, "UTC")).toBe("Dec 2025");
  });
});

describe("formatSet", () => {
  it("formats weighted and bodyweight sets", () => {
    expect(formatSet({ weightKg: 52.5, reps: 8 })).toBe("52.5 kg × 8");
    expect(formatSet({ weightKg: null, reps: 14 })).toBe("BW × 14");
  });
});
