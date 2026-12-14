import { describe, expect, it } from "vitest";
import type { ActiveWorkoutDTO, EntryDTO, SetDTO } from "@/types/workout";
import { initWorkoutState, workoutReducer } from "./workout-reducer";

function set(id: string, completed = false): SetDTO {
  return { id, order: 0, type: "WORKING", weightKg: 40, reps: 8, rpe: null, notes: null, completed };
}

function entry(id: string, sets: SetDTO[]): EntryDTO {
  return {
    id,
    order: 0,
    supersetGroup: null,
    notes: null,
    exercise: { id: `ex-${id}`, name: id, equipment: null },
    sets,
    lastSession: null,
    recommendation: null,
  };
}

function workout(entries: EntryDTO[]): ActiveWorkoutDTO {
  return {
    id: "w",
    name: "Push",
    location: null,
    startedAt: "2026-12-14T10:00:00.000Z",
    notes: null,
    completed: false,
    durationMin: null,
    entries,
  };
}

describe("workoutReducer", () => {
  const start = () =>
    initWorkoutState(
      workout([
        entry("a", [set("a1", true), set("a2")]),
        entry("b", [set("b1"), set("b2")]),
        entry("c", [set("c1")]),
      ]),
    );

  it("opens on the first exercise with sets left", () => {
    expect(start().expandedEntryId).toBe("a");
  });

  it("advances after an exercise's last set and remembers it as just finished", () => {
    const state = workoutReducer(start(), { type: "log-set", entryId: "a", setId: "a2", restSeconds: 90 });
    expect(state.expandedEntryId).toBe("b");
    expect(state.lastFinishedEntryId).toBe("a");
    expect(state.rest?.seconds).toBe(90);
  });

  it("forgets the finished exercise on the next log or jump", () => {
    const finished = workoutReducer(start(), { type: "log-set", entryId: "a", setId: "a2", restSeconds: 90 });
    expect(
      workoutReducer(finished, { type: "log-set", entryId: "b", setId: "b1", restSeconds: 90 })
        .lastFinishedEntryId,
    ).toBe(null);
    expect(workoutReducer(finished, { type: "expand-entry", entryId: "c" }).lastFinishedEntryId).toBe(null);
    expect(workoutReducer(finished, { type: "remove-entry", entryId: "a" }).lastFinishedEntryId).toBe(null);
  });

  it("stays on the last exercise when nothing is left", () => {
    let state = initWorkoutState(workout([entry("a", [set("a1")])]));
    state = workoutReducer(state, { type: "log-set", entryId: "a", setId: "a1", restSeconds: null });
    expect(state.expandedEntryId).toBe("a");
    expect(state.lastFinishedEntryId).toBe(null);
    expect(state.rest).toBe(null);
  });
});
