import { describe, expect, it } from "vitest";
import type { EntryDTO, SetDTO } from "@/types/workout";
import {
  entryChange,
  entryProgress,
  isEntryDone,
  lastLabel,
  loggedLabel,
  nextSetIndex,
  primaryAction,
  setHeading,
  targetLabel,
} from "./logger-view";

let ids = 0;
function set(weightKg: number | null, reps: number, completed: boolean, type: SetDTO["type"] = "WORKING"): SetDTO {
  ids += 1;
  return { id: `s${ids}`, order: ids, type, weightKg, reps, rpe: null, notes: null, completed };
}

function entry(id: string, sets: SetDTO[], extra: Partial<EntryDTO> = {}): EntryDTO {
  return {
    id,
    order: 0,
    supersetGroup: null,
    notes: null,
    exercise: { id: `ex-${id}`, name: id, equipment: null },
    sets,
    lastSession: null,
    recommendation: null,
    ...extra,
  };
}

const dip = entry(
  "Dip",
  [set(20, 10, true, "WARMUP"), set(45, 7, true), set(45, 7, false), set(45, 6, false)],
  {
    lastSession: {
      date: "2026-12-07T12:00:00.000Z",
      sets: [
        { type: "WORKING", weightKg: 45, reps: 6 },
        { type: "WORKING", weightKg: 45, reps: 6 },
        { type: "WORKING", weightKg: 45, reps: 5 },
      ],
    },
    recommendation: { action: "add-rep", targetWeightKg: 45, targetReps: 7, reason: "Add a rep" },
  },
);

describe("set navigation", () => {
  it("finds the next set and the progress", () => {
    expect(nextSetIndex(dip)).toBe(2);
    expect(entryProgress(dip)).toEqual({ done: 2, total: 4 });
    expect(isEntryDone(dip)).toBe(false);
    expect(isEntryDone(entry("Empty", []))).toBe(false);
  });

  it("names sets among working sets", () => {
    expect(setHeading(dip, 0)).toBe("Warm-up");
    expect(setHeading(dip, 2)).toBe("Set 2 of 3");
    const withDrop = entry("Curl", [set(15, 10, false), set(10, 12, false, "DROPSET")]);
    expect(setHeading(withDrop, 1)).toBe("Drop set");
  });
});

describe("labels", () => {
  it("shows last time, the aim and what's logged", () => {
    expect(lastLabel(dip)).toBe("45 kg × 6, 6, 5");
    expect(targetLabel(dip)).toBe("45 kg × 7");
    expect(loggedLabel(dip)).toBe("45 kg × 7"); // warm-ups left out
    expect(lastLabel(entry("New", []))).toBeNull();
    expect(
      targetLabel(
        entry("Pull-up", [], {
          recommendation: { action: "add-rep", targetWeightKg: null, targetReps: 12, reason: "" },
        }),
      ),
    ).toBe("12 reps");
  });

  it("compares logged sets with last time", () => {
    const done = { ...dip, sets: dip.sets.map((s) => ({ ...s, completed: true })) };
    // 45 × 7, 7, 6 = 20 reps at 45 kg vs 17 last time.
    expect(entryChange(done)).toEqual({ label: "+3 reps", tone: "up" });
    expect(entryChange(entry("Fresh", [set(10, 10, false)]))).toBeNull();
    expect(entryChange(entry("First", [set(10, 10, true)]))).toEqual({ label: "First time", tone: "neutral" });
  });
});

describe("primaryAction", () => {
  const press = entry("Press", [set(42, 6, true), set(42, 5, true)]);
  const pushdown = entry("Pushdown", [set(35, 9, false)]);
  const raise = entry("Raise", [set(12.5, 13, false)]);

  it("logs the next set", () => {
    expect(primaryAction([press, dip, pushdown], "Dip")).toEqual({
      kind: "log",
      setIndex: 2,
      label: "Log set 2 · 45 kg × 7",
    });
    const warm = entry("Squat", [set(60, 8, false, "WARMUP"), set(100, 5, false)]);
    expect(primaryAction([warm], "Squat")).toMatchObject({ label: "Log warm-up · 60 kg × 8" });
    const bodyweight = entry("Pull-up", [set(null, 12, false)]);
    expect(primaryAction([bodyweight], "Pull-up")).toMatchObject({ label: "Log set 1 · BW × 12" });
  });

  it("moves on once the exercise is done, wrapping round to skipped ones", () => {
    expect(primaryAction([press, pushdown, raise], "Press")).toEqual({
      kind: "next",
      entryId: "Pushdown",
      name: "Pushdown",
    });
    const doneRaise = entry("Raise", [set(12.5, 13, true)]);
    expect(primaryAction([pushdown, press, doneRaise], "Raise")).toMatchObject({
      kind: "next",
      entryId: "Pushdown",
    });
  });

  it("adds a set to an empty exercise and finishes when nothing is left", () => {
    expect(primaryAction([entry("Empty", [])], "Empty")).toEqual({ kind: "add-set" });
    expect(primaryAction([press], "Press")).toEqual({ kind: "finish" });
  });
});
