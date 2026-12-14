"use client";

// The Exercises tab, "yours first": recent lifts with their latest top set
// and change, then what you've done before, then the rest of the library.
// Same ranked name+alias search as the in-workout picker ("ohp", "RDL").
import { Search, SearchX } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup, ListRow, ListSection } from "@/components/ui/list";
import { ChangeLabel } from "@/components/workout/change-label";
import { searchExercises } from "@/lib/exercise-search";
import { plural } from "@/lib/utils";
import type { LibraryEntryDTO } from "@/types/workout";

const SECTIONS: { group: LibraryEntryDTO["group"]; title: string; action?: string }[] = [
  { group: "recent", title: "Recent", action: "Last 4 weeks" },
  { group: "earlier", title: "Earlier" },
  { group: "new", title: "Not done yet" },
];

function ExerciseRow({ exercise }: { exercise: LibraryEntryDTO }) {
  return (
    <ListRow
      href={`/exercises/${exercise.id}`}
      title={exercise.name}
      subtitle={exercise.detail}
      trailing={exercise.change && <ChangeLabel change={exercise.change} />}
    />
  );
}

export function LibraryBrowser({ exercises }: { exercises: LibraryEntryDTO[] }) {
  const [query, setQuery] = useState("");
  const trimmed = query.trim();

  const results = useMemo(
    () => (trimmed ? searchExercises(exercises, trimmed).map((match) => match.exercise) : []),
    [exercises, trimmed],
  );

  return (
    <>
      <label className="relative mb-6 block">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name or alias"
          aria-label="Search exercises"
          className="w-full rounded-field bg-surface py-2.5 pr-3 pl-9 text-base outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-accent/50 md:text-sm"
        />
      </label>

      {trimmed ? (
        results.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No exercises match"
            description={`Nothing in the library matches “${trimmed}”. You can create custom exercises while logging a workout.`}
          />
        ) : (
          <ListSection title={plural(results.length, "result")}>
            <ListGroup>
              {results.map((exercise) => (
                <ExerciseRow key={exercise.id} exercise={exercise} />
              ))}
            </ListGroup>
          </ListSection>
        )
      ) : (
        SECTIONS.map(({ group, title, action }) => {
          const items = exercises.filter((exercise) => exercise.group === group);
          if (items.length === 0) return null;
          return (
            <ListSection key={group} title={title} action={action ?? String(items.length)}>
              <ListGroup>
                {items.map((exercise) => (
                  <ExerciseRow key={exercise.id} exercise={exercise} />
                ))}
              </ListGroup>
            </ListSection>
          );
        })
      )}
    </>
  );
}
