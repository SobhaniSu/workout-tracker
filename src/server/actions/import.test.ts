import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/services/import", () => ({
  commitImport: vi.fn(),
  prepareImport: vi.fn(),
  undoImportBatch: vi.fn(),
}));

import { commitImport } from "@/server/services/import";
import { commitImportAction } from "./import";

describe("commitImportAction validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("says where an out-of-range value is and saves nothing", async () => {
    const result = await commitImportAction({
      workouts: [
        {
          date: "2023-11-20",
          name: "Push",
          force: false,
          exercises: [
            {
              resolution: { kind: "skip" },
              sets: [
                { type: "WORKING", weightKg: 80, reps: 8 },
                { type: "WORKING", weightKg: 100, reps: 655 },
              ],
            },
          ],
        },
      ],
    });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(
      /^Nothing was imported: workout 2023-11-20, exercise 1, set 2, reps: /,
    );
    expect(commitImport).not.toHaveBeenCalled();
  });
});
