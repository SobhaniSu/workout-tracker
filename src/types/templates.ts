import type { SetType } from "@prisma/client";

export type TemplateSetDTO = {
  id: string;
  order: number;
  type: SetType;
  /** Rep scheme lives in the template. */
  targetReps: number;
  /** null = the recommendation engine picks the load ("Auto"). */
  targetWeightKg: number | null;
};

export type TemplateEntryDTO = {
  id: string;
  order: number;
  supersetGroup: number | null;
  notes: string | null;
  exercise: { id: string; name: string; equipment: string | null };
  sets: TemplateSetDTO[];
};

export type TemplateDetailDTO = {
  id: string;
  name: string;
  notes: string | null;
  archived: boolean;
  entries: TemplateEntryDTO[];
};

export type TemplateListItemDTO = {
  id: string;
  name: string;
  archived: boolean;
  exerciseCount: number;
  setCount: number;
  exerciseNames: string[];
  updatedAt: string;
};
