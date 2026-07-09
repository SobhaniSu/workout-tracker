"use client";

// Searchable library view. Same ranked name+alias search as the in-workout
// picker, so "ohp" or "RDL" find the right exercise here too.
import { Search, SearchX } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  CATEGORY_LABELS,
  EQUIPMENT_LABELS,
  MUSCLE_GROUP_LABELS,
} from "@/lib/constants";
import { searchExercises } from "@/lib/exercise-search";
import type {
  EquipmentType,
  ExerciseCategory,
  MuscleGroup,
  MuscleRole,
} from "@prisma/client";

export type LibraryEntry = {
  id: string;
  name: string;
  category: ExerciseCategory;
  equipment: EquipmentType | null;
  aliases: string[];
  muscles: { muscle: MuscleGroup; role: MuscleRole }[];
};

const CATEGORY_ORDER: ExerciseCategory[] = ["STRENGTH", "CARDIO", "MOBILITY"];

export function LibraryBrowser({ exercises }: { exercises: LibraryEntry[] }) {
  const [query, setQuery] = useState("");
  const trimmed = query.trim();

  const visible = useMemo(() => {
    if (!trimmed) return exercises;
    return searchExercises(exercises, trimmed).map((match) => match.exercise);
  }, [exercises, trimmed]);

  const byCategory = CATEGORY_ORDER.map((category) => ({
    category,
    items: visible.filter((exercise) => exercise.category === category),
  })).filter((group) => group.items.length > 0);

  return (
    <>
      <div className="relative mb-6">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name or alias…"
          aria-label="Search exercises"
          className="w-full rounded-field border border-border bg-surface py-2.5 pr-3 pl-9 outline-none placeholder:text-fg-subtle focus:border-accent md:text-sm"
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No exercises match"
          description={`Nothing in the library matches “${trimmed}”. You can create custom exercises while logging a workout.`}
        />
      ) : (
        <div className="space-y-10">
          {byCategory.map(({ category, items }) => (
            <section key={category}>
              <h2 className="mb-3 text-xs font-medium tracking-wide text-fg-subtle uppercase">
                {CATEGORY_LABELS[category]} · {items.length}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {items.map((exercise) => (
                  <Link key={exercise.id} href={`/exercises/${exercise.id}`}>
                    <Card className="h-full p-5 transition-colors hover:border-border-strong">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-sm font-semibold tracking-tight">
                          {exercise.name}
                        </h3>
                        {exercise.equipment && (
                          <Badge variant="outline">
                            {EQUIPMENT_LABELS[exercise.equipment]}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {exercise.muscles.map((mapping) => (
                          <Badge
                            key={mapping.muscle}
                            variant={
                              mapping.role === "PRIMARY" ? "accent" : "default"
                            }
                          >
                            {MUSCLE_GROUP_LABELS[mapping.muscle]}
                          </Badge>
                        ))}
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
