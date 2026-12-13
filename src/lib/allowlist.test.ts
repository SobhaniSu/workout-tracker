import { describe, expect, it } from "vitest";
import { isAllowedEmail, normalizeEmail } from "./allowlist";

describe("normalizeEmail", () => {
  it("strips whitespace, surrounding quotes, and case", () => {
    expect(normalizeEmail('  "Owner@Example.com" \n')).toBe("owner@example.com");
    expect(normalizeEmail("'owner@example.com'")).toBe("owner@example.com");
  });

  it("returns an empty string for missing input", () => {
    expect(normalizeEmail(undefined)).toBe("");
    expect(normalizeEmail(null)).toBe("");
  });
});

describe("isAllowedEmail", () => {
  it("matches the configured address despite pasting artifacts", () => {
    expect(isAllowedEmail("owner@example.com", ' "OWNER@example.com" ')).toBe(true);
  });

  it("rejects any other address", () => {
    expect(isAllowedEmail("stranger@example.com", "owner@example.com")).toBe(false);
  });

  it("allows no one when the allowlist is missing or blank", () => {
    expect(isAllowedEmail("owner@example.com", undefined)).toBe(false);
    expect(isAllowedEmail("owner@example.com", '  ""  ')).toBe(false);
    expect(isAllowedEmail("", "")).toBe(false);
  });
});
