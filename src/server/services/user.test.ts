// The data-access-layer identity check is the real security boundary, so
// every way in (and every way it must refuse) is pinned down here.
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const findFirst = vi.fn();
const findUnique = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findFirst: () => findFirst(), findUnique: (args: unknown) => findUnique(args) } },
}));

const OWNER = { id: "u1", name: "Suren", email: "owner@example.com" };

async function load() {
  vi.resetModules();
  return import("./user");
}

describe("getOwnerUser", () => {
  beforeEach(() => {
    authMock.mockReset();
    findFirst.mockReset().mockResolvedValue(OWNER);
    findUnique.mockReset();
    vi.unstubAllEnvs();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_DISABLED", "");
  });

  it("resolves the user from a valid session email", async () => {
    authMock.mockResolvedValue({ user: { email: "Owner@Example.com" } });
    findUnique.mockResolvedValue(OWNER);
    const { getOwnerUser } = await load();
    await expect(getOwnerUser()).resolves.toEqual(OWNER);
    expect(findUnique).toHaveBeenCalledWith({
      where: { email: "owner@example.com" },
    });
  });

  it("refuses when there is no session", async () => {
    authMock.mockResolvedValue(null);
    const { getOwnerUser, UnauthorizedError } = await load();
    await expect(getOwnerUser()).rejects.toBeInstanceOf(UnauthorizedError);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("refuses a session object that carries no user", async () => {
    // The Auth.js fail-open class of bug: a populated auth object without a user.
    authMock.mockResolvedValue({ error: "Configuration" });
    const { getOwnerUser, UnauthorizedError } = await load();
    await expect(getOwnerUser()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("refuses a session whose email has no matching user", async () => {
    authMock.mockResolvedValue({ user: { email: "stranger@example.com" } });
    findUnique.mockResolvedValue(null);
    const { getOwnerUser, UnauthorizedError } = await load();
    await expect(getOwnerUser()).rejects.toBeInstanceOf(UnauthorizedError);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("ignores AUTH_DISABLED in production", async () => {
    vi.stubEnv("AUTH_DISABLED", "1");
    authMock.mockResolvedValue(null);
    const { getOwnerUser, UnauthorizedError } = await load();
    await expect(getOwnerUser()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("honors AUTH_DISABLED in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_DISABLED", "1");
    const { getOwnerUser } = await load();
    await expect(getOwnerUser()).resolves.toEqual(OWNER);
    expect(authMock).not.toHaveBeenCalled();
  });

  it("acts as the owner inside runAsSystem, and only there", async () => {
    authMock.mockResolvedValue(null);
    const { getOwnerUser, runAsSystem, UnauthorizedError } = await load();
    await expect(runAsSystem(() => getOwnerUser())).resolves.toEqual(OWNER);
    await expect(getOwnerUser()).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
