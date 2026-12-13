// Bounds an imported set must satisfy. Shared by the parser (a line whose
// sets fall outside them is reported as unreadable in the preview) and the
// commit validation, so a preview can never offer something the commit
// then rejects.
export const IMPORT_LIMITS = {
  minReps: 1,
  maxReps: 200,
  maxWeightKg: 1000,
} as const;
