// Client-side state for the active workout screen. The reducer applies every
// change optimistically; persistence happens in parallel via the mutation
// queue. State here always reflects what the user sees.
import type { ActiveWorkoutDTO, EntryDTO, SetDTO } from "@/types/workout";

export type RestState = {
  seconds: number;
  startedAt: number;
  key: number; // bump to restart the timer on consecutive logs
};

export type WorkoutState = {
  workout: ActiveWorkoutDTO;
  expandedEntryId: string | null;
  editingSetId: string | null;
  rest: RestState | null;
  /**
   * The exercise just finished by auto-advance — the focus view shows it as
   * "Dip done · +2 reps" on the next one. Cleared by the next log or jump.
   */
  lastFinishedEntryId: string | null;
  /** Sets whose values the user explicitly edited — never overwritten by propagation. */
  touchedSetIds: ReadonlySet<string>;
};

export type SetValuePatch = Partial<
  Pick<SetDTO, "weightKg" | "reps" | "rpe" | "type" | "notes">
>;

export type WorkoutStateAction =
  | { type: "expand-entry"; entryId: string | null }
  | { type: "edit-set"; setId: string | null }
  | { type: "set-values"; entryId: string; setId: string; values: SetValuePatch }
  | {
      type: "propagate-values";
      entryId: string;
      setIds: string[];
      values: Pick<SetDTO, "weightKg" | "reps">;
    }
  | { type: "log-set"; entryId: string; setId: string; restSeconds: number | null }
  | { type: "add-set"; entryId: string; set: SetDTO }
  | { type: "reconcile-set"; entryId: string; tempId: string; realId: string }
  | { type: "delete-set"; entryId: string; setId: string }
  | { type: "add-entry"; entry: EntryDTO }
  | { type: "replace-entry"; entryId: string; entry: EntryDTO }
  | { type: "remove-entry"; entryId: string }
  | { type: "entry-notes"; entryId: string; notes: string | null }
  | { type: "superset"; entryIds: string[]; group: number | null }
  | { type: "rename"; name: string }
  | { type: "rest-dismiss" }
  | { type: "rest-add"; seconds: number };

export function entryHasPlannedSets(entry: EntryDTO): boolean {
  return entry.sets.some((set) => !set.completed);
}

function firstIncompleteEntryId(entries: EntryDTO[]): string | null {
  return (
    entries.find(entryHasPlannedSets)?.id ?? entries[0]?.id ?? null
  );
}

export function initWorkoutState(workout: ActiveWorkoutDTO): WorkoutState {
  return {
    workout,
    expandedEntryId: firstIncompleteEntryId(workout.entries),
    editingSetId: null,
    rest: null,
    lastFinishedEntryId: null,
    touchedSetIds: new Set(),
  };
}

function mapEntry(
  state: WorkoutState,
  entryId: string,
  fn: (entry: EntryDTO) => EntryDTO,
): WorkoutState {
  return {
    ...state,
    workout: {
      ...state.workout,
      entries: state.workout.entries.map((entry) =>
        entry.id === entryId ? fn(entry) : entry,
      ),
    },
  };
}

export function workoutReducer(
  state: WorkoutState,
  action: WorkoutStateAction,
): WorkoutState {
  switch (action.type) {
    case "expand-entry":
      return {
        ...state,
        expandedEntryId: action.entryId,
        editingSetId: null,
        lastFinishedEntryId: null,
      };

    case "edit-set":
      return { ...state, editingSetId: action.setId };

    case "set-values": {
      const next = mapEntry(state, action.entryId, (entry) => ({
        ...entry,
        sets: entry.sets.map((set) =>
          set.id === action.setId ? { ...set, ...action.values } : set,
        ),
      }));
      return {
        ...next,
        touchedSetIds: new Set([...state.touchedSetIds, action.setId]),
      };
    }

    case "propagate-values":
      return mapEntry(state, action.entryId, (entry) => ({
        ...entry,
        sets: entry.sets.map((set) =>
          action.setIds.includes(set.id) ? { ...set, ...action.values } : set,
        ),
      }));

    case "log-set": {
      const next = mapEntry(state, action.entryId, (entry) => ({
        ...entry,
        sets: entry.sets.map((set) =>
          set.id === action.setId ? { ...set, completed: true } : set,
        ),
      }));
      const entry = next.workout.entries.find((e) => e.id === action.entryId);
      const entryDone = entry ? !entryHasPlannedSets(entry) : false;
      // Auto-advance: when the exercise is finished, expand the next one
      // that still has planned sets (searching forward, then wrapping).
      let expandedEntryId = next.expandedEntryId;
      if (entryDone && entry) {
        const entries = next.workout.entries;
        const index = entries.findIndex((e) => e.id === entry.id);
        const following = [
          ...entries.slice(index + 1),
          ...entries.slice(0, index),
        ].find(entryHasPlannedSets);
        expandedEntryId = following ? following.id : entry.id;
      }
      return {
        ...next,
        expandedEntryId,
        lastFinishedEntryId:
          entry && entryDone && expandedEntryId !== entry.id ? entry.id : null,
        rest:
          action.restSeconds !== null
            ? {
                seconds: action.restSeconds,
                startedAt: Date.now(),
                key: (state.rest?.key ?? 0) + 1,
              }
            : state.rest,
      };
    }

    case "add-set":
      return mapEntry(state, action.entryId, (entry) => ({
        ...entry,
        sets: [...entry.sets, action.set],
      }));

    case "reconcile-set":
      return mapEntry(state, action.entryId, (entry) => ({
        ...entry,
        sets: entry.sets.map((set) =>
          set.id === action.tempId ? { ...set, id: action.realId } : set,
        ),
      }));

    case "delete-set":
      return mapEntry(state, action.entryId, (entry) => ({
        ...entry,
        sets: entry.sets.filter((set) => set.id !== action.setId),
      }));

    case "add-entry":
      return {
        ...state,
        workout: {
          ...state.workout,
          entries: [...state.workout.entries, action.entry],
        },
        expandedEntryId: action.entry.id,
      };

    case "replace-entry":
      return {
        ...state,
        workout: {
          ...state.workout,
          entries: state.workout.entries.map((entry) =>
            entry.id === action.entryId ? action.entry : entry,
          ),
        },
        expandedEntryId: action.entry.id,
      };

    case "remove-entry": {
      const entries = state.workout.entries.filter(
        (entry) => entry.id !== action.entryId,
      );
      return {
        ...state,
        workout: { ...state.workout, entries },
        expandedEntryId:
          state.expandedEntryId === action.entryId
            ? firstIncompleteEntryId(entries)
            : state.expandedEntryId,
        lastFinishedEntryId:
          state.lastFinishedEntryId === action.entryId ? null : state.lastFinishedEntryId,
      };
    }

    case "entry-notes":
      return mapEntry(state, action.entryId, (entry) => ({
        ...entry,
        notes: action.notes,
      }));

    case "superset":
      return {
        ...state,
        workout: {
          ...state.workout,
          entries: state.workout.entries.map((entry) =>
            action.entryIds.includes(entry.id)
              ? { ...entry, supersetGroup: action.group }
              : entry,
          ),
        },
      };

    case "rename":
      return { ...state, workout: { ...state.workout, name: action.name } };

    case "rest-dismiss":
      return { ...state, rest: null };

    case "rest-add":
      return state.rest
        ? {
            ...state,
            rest: { ...state.rest, seconds: state.rest.seconds + action.seconds },
          }
        : state;

    default:
      return state;
  }
}
