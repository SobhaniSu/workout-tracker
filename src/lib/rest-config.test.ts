import { describe, expect, it } from "vitest";
import { DEFAULT_REST_CONFIG, resolveRestSeconds } from "./rest-config";

describe("resolveRestSeconds", () => {
  it("uses per-type defaults", () => {
    expect(resolveRestSeconds("WORKING")).toBe(120);
    expect(resolveRestSeconds("WARMUP")).toBe(60);
    expect(resolveRestSeconds("DROPSET")).toBe(120);
  });

  it("returns null when the timer is disabled", () => {
    expect(
      resolveRestSeconds("WORKING", { ...DEFAULT_REST_CONFIG, enabled: false }),
    ).toBeNull();
  });

  it("respects config overrides", () => {
    expect(
      resolveRestSeconds("WORKING", { ...DEFAULT_REST_CONFIG, workingSec: 180 }),
    ).toBe(180);
  });
});
