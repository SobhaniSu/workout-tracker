import { describe, expect, it } from "vitest";
import { aliasesToLearn } from "./aliases";

describe("aliasesToLearn", () => {
  it("learns unrecognized names mapped to an existing exercise", () => {
    expect(
      aliasesToLearn([
        { rawName: "Bankdrücken", matchedVia: null, exerciseId: "bench" },
        { rawName: "Kniebeuge ", matchedVia: null, exerciseId: "squat" },
      ]),
    ).toEqual([
      { alias: "Bankdrücken", exerciseId: "bench" },
      { alias: "Kniebeuge", exerciseId: "squat" },
    ]);
  });

  it("skips names the matcher already recognized", () => {
    expect(
      aliasesToLearn([{ rawName: "OHP", matchedVia: "alias", exerciseId: "ohp" }]),
    ).toEqual([]);
  });

  it("skips names that will be created or skipped", () => {
    expect(
      aliasesToLearn([{ rawName: "Incline Bench Smith", matchedVia: null, exerciseId: null }]),
    ).toEqual([]);
  });

  it("dedupes spellings that normalize to the same key", () => {
    expect(
      aliasesToLearn([
        { rawName: "Bankdrücken", matchedVia: null, exerciseId: "bench" },
        { rawName: "bankdrücken", matchedVia: null, exerciseId: "bench" },
      ]),
    ).toHaveLength(1);
  });
});
