import { describe, expect, it, vi } from "vitest";
import { EMAIL } from "./brand/colors";
import {
  DEFAULT_SENDER,
  sendSignInEmail,
  senderWithName,
  signInEmail,
  validityLabel,
} from "./sign-in-email";

// A link shaped like Auth.js's: callback URL with callbackUrl, token, email.
const URL_ = `https://workout-tracker-neural-network1.vercel.app/api/auth/callback/resend?${new URLSearchParams(
  {
    callbackUrl: "https://workout-tracker-neural-network1.vercel.app/",
    token: "abc123",
    email: "owner@example.com",
  },
)}`;

describe("signInEmail", () => {
  const email = signInEmail({ url: URL_ });

  it("names the app, not the web address, in the subject and heading", () => {
    expect(email.subject).toBe("Sign in to NITOR");
    expect(email.html).toContain("<title>Sign in to NITOR</title>");
    expect(email.text.startsWith("Sign in to NITOR\n")).toBe(true);
    expect(email.subject).not.toContain("vercel");
  });

  it("puts the exact link in the button, HTML-escaped", () => {
    const href = email.html.match(/<a href="([^"]+)"/)?.[1];
    expect(href).toBe(URL_.replace(/&/g, "&amp;"));
    expect(email.html).toContain(">Sign in</a>");
  });

  it("keeps the raw link in the plain-text version", () => {
    expect(email.text).toContain(`\n${URL_}\n`);
  });

  it("names the address only in the small print, unlinkable", () => {
    expect(email.html).toContain(
      "signs you in on workout-tracker-neural-network1&#8203;.vercel&#8203;.app",
    );
    expect(email.text).toContain("signs you in on workout-tracker-neural-network1.vercel.app");
  });

  it("says how long the link works, from the provider's maxAge", () => {
    expect(email.text).toContain("works once, within 24 hours");
    expect(signInEmail({ url: URL_, maxAgeSeconds: 600 }).html).toContain(
      "works once, within 10 minutes",
    );
  });

  it("escapes anything in the link that could break out of the attribute", () => {
    const hostile = 'https://example.com/cb?x="><script>alert(1)</script>&y=\'';
    const { html } = signInEmail({ url: hostile });
    expect(html).not.toContain("<script>");
    expect(html).not.toMatch(/href="[^"]*"[^ >]/);
    expect(html).toContain("&quot;&gt;&lt;script&gt;");
  });

  it("uses the email palette: bronze-ink button with travertine text", () => {
    expect(email.html).toContain(`bgcolor="${EMAIL.button}"`);
    expect(email.html).toContain(`color:${EMAIL.buttonText}`);
    expect(email.html).toContain(`background:${EMAIL.page}`);
  });
});

describe("validityLabel", () => {
  it.each([
    [86400, "24 hours"],
    [3600, "1 hour"],
    [5400, "2 hours"],
    [900, "15 minutes"],
    [60, "1 minute"],
    [10, "1 minute"],
  ])("%ss → %s", (seconds, label) => {
    expect(validityLabel(seconds)).toBe(label);
  });
});

describe("sendSignInEmail", () => {
  const params = {
    to: "owner@example.com",
    from: "NITOR <onboarding@resend.dev>",
    apiKey: "re_test_key",
    url: URL_,
    maxAgeSeconds: 86400,
  };

  it("posts the email to Resend with the key, sender and recipient", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendSignInEmail(params, fetchImpl as unknown as typeof fetch);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [endpoint, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(endpoint).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      Authorization: "Bearer re_test_key",
      "Content-Type": "application/json",
    });
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      from: "NITOR <onboarding@resend.dev>",
      to: "owner@example.com",
      subject: "Sign in to NITOR",
    });
    expect(body.html).toContain("Sign in</a>");
    expect(body.text).toContain(URL_);
  });

  it("throws Resend's own explanation when it refuses", async () => {
    const fetchImpl = vi.fn(
      async () => new Response('{"message":"API key is invalid"}', { status: 401 }),
    );
    await expect(sendSignInEmail(params, fetchImpl as unknown as typeof fetch)).rejects.toThrow(
      'Resend error: 401 {"message":"API key is invalid"}',
    );
  });
});

describe("senderWithName", () => {
  it.each([
    ["onboarding@resend.dev", "NITOR <onboarding@resend.dev>"],
    ["  login@example.com  ", "NITOR <login@example.com>"],
    ["NITOR <onboarding@resend.dev>", "NITOR <onboarding@resend.dev>"],
    ["Coach <login@example.com>", "Coach <login@example.com>"],
    ["", DEFAULT_SENDER],
    ["   ", DEFAULT_SENDER],
    [undefined, DEFAULT_SENDER],
  ])("%j → %s", (value, sender) => {
    expect(senderWithName(value)).toBe(sender);
  });
});
