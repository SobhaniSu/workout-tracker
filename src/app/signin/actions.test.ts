// The sign-in action must turn every Auth.js failure into a typed redirect
// back to /signin, while letting the success redirect pass through untouched.
import { AccessDenied, MissingSecret } from "@auth/core/errors";
import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signInMock = vi.fn();
vi.mock("@/auth", () => ({ signIn: (...args: unknown[]) => signInMock(...args) }));
// next-auth re-exports AuthError from @auth/core; importing next-auth itself
// outside Next's bundler fails on its bare `next/server` import.
vi.mock("next-auth", async () => ({
  AuthError: (await import("@auth/core/errors")).AuthError,
}));

function form(email: string) {
  const data = new FormData();
  data.set("email", email);
  return data;
}

/** Next's redirect() throws an error whose digest carries the target URL. */
async function redirectTarget(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const digest = (error as { digest?: string }).digest ?? "";
    expect(digest.startsWith("NEXT_REDIRECT")).toBe(true);
    return digest.split(";")[2];
  }
  throw new Error("expected a redirect");
}

describe("requestMagicLink", () => {
  beforeEach(() => {
    signInMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("passes the trimmed email to the email provider", async () => {
    signInMock.mockImplementation(() => redirect("/signin?sent=1"));
    const { requestMagicLink } = await import("./actions");
    await redirectTarget(requestMagicLink(form("  owner@example.com ")));
    expect(signInMock).toHaveBeenCalledWith("resend", {
      email: "owner@example.com",
      redirectTo: "/",
    });
  });

  it("lets the success redirect through untouched", async () => {
    signInMock.mockImplementation(() => redirect("/signin?sent=1"));
    const { requestMagicLink } = await import("./actions");
    expect(await redirectTarget(requestMagicLink(form("owner@example.com")))).toBe(
      "/signin?sent=1",
    );
  });

  it("maps a rejected address to AccessDenied", async () => {
    signInMock.mockRejectedValue(new AccessDenied());
    const { requestMagicLink } = await import("./actions");
    expect(await redirectTarget(requestMagicLink(form("x@example.com")))).toBe(
      "/signin?error=AccessDenied",
    );
  });

  it("maps a configuration error to its Auth.js type", async () => {
    signInMock.mockRejectedValue(new MissingSecret());
    const { requestMagicLink } = await import("./actions");
    expect(await redirectTarget(requestMagicLink(form("x@example.com")))).toBe(
      "/signin?error=MissingSecret",
    );
  });

  it("maps an email-provider failure to EmailSignInError", async () => {
    signInMock.mockRejectedValue(new Error("Resend error: 403"));
    const { requestMagicLink } = await import("./actions");
    expect(await redirectTarget(requestMagicLink(form("x@example.com")))).toBe(
      "/signin?error=EmailSignInError",
    );
  });
});
