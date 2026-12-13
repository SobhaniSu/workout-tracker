import { describe, expect, it } from "vitest";
import { withConnectTimeout } from "./db-url";

describe("withConnectTimeout", () => {
  it("adds a 15 s connect timeout to Postgres URLs", () => {
    const url = withConnectTimeout("postgresql://u:p@host.neon.tech/db?sslmode=require")!;
    const parsed = new URL(url);
    expect(parsed.searchParams.get("connect_timeout")).toBe("15");
    expect(parsed.searchParams.get("sslmode")).toBe("require");
    expect(parsed.username).toBe("u");
    expect(parsed.password).toBe("p");
    expect(parsed.host).toBe("host.neon.tech");
  });

  it("keeps an explicit connect_timeout", () => {
    const url = "postgresql://u:p@host/db?connect_timeout=30";
    expect(withConnectTimeout(url)).toBe(url);
  });

  it("leaves missing and non-Postgres values untouched", () => {
    expect(withConnectTimeout(undefined)).toBeUndefined();
    expect(withConnectTimeout("YOUR_POOLED_URL")).toBe("YOUR_POOLED_URL");
    expect(withConnectTimeout("file:./dev.db")).toBe("file:./dev.db");
  });
});
