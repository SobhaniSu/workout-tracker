// The magic-link email, in place of Auth.js's built-in one, whose subject
// and heading name the web address ("Sign in to workout-tracker-….vercel.app").
// Ours says "Sign in to NITOR" and names the address only in the small print,
// where it explains something real: a sign-in counts only on the address the
// link opens, and Vercel serves the app under several.
//
// Sent the way Auth.js's Resend provider sends it (same endpoint, same
// error), so the sign-in action's error handling and logging are unchanged.
import { EMAIL } from "./brand/colors";

const SANS = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Helvetica, Arial, sans-serif";
// Mail apps can't load the app's display face; a serif in wide tracking
// keeps the wordmark's character.
const SERIF = "Georgia, 'Times New Roman', serif";

/** Escapes text for HTML element content and double-quoted attributes. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** "24 hours", "1 hour", "15 minutes": how long the link stays valid. */
export function validityLabel(maxAgeSeconds: number): string {
  if (maxAgeSeconds >= 3600) {
    const hours = Math.round(maxAgeSeconds / 3600);
    return `${hours} hour${hours === 1 ? "" : "s"}`;
  }
  const minutes = Math.max(1, Math.round(maxAgeSeconds / 60));
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

export interface SignInEmail {
  subject: string;
  html: string;
  text: string;
}

/** Auth.js's default link lifetime (the Resend provider's maxAge). */
const DEFAULT_MAX_AGE = 24 * 60 * 60;

export function signInEmail({
  url,
  maxAgeSeconds = DEFAULT_MAX_AGE,
}: {
  url: string;
  maxAgeSeconds?: number;
}): SignInEmail {
  const { host } = new URL(url);
  const validity = validityLabel(maxAgeSeconds);
  const href = escapeHtml(url);
  // A zero-width space before each dot stops mail apps from turning the
  // address into a second, confusing link (as Auth.js's template does).
  const shownHost = escapeHtml(host).replace(/\./g, "&#8203;.");
  const preview = `Your sign-in link. It works once, within ${validity}.`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>Sign in to NITOR</title>
</head>
<body style="margin:0;padding:0;background:${EMAIL.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preview}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${EMAIL.page};">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:440px;background:${EMAIL.card};border:1px solid ${EMAIL.rule};border-radius:12px;">
<tr><td style="padding:36px 32px 32px;font-family:${SANS};">
<p style="margin:0 0 28px;font-family:${SERIF};font-size:18px;line-height:24px;letter-spacing:0.16em;color:${EMAIL.ink};">NITOR</p>
<h1 style="margin:0 0 8px;font-family:${SANS};font-size:20px;line-height:28px;font-weight:600;color:${EMAIL.ink};">Sign in</h1>
<p style="margin:0 0 24px;font-family:${SANS};font-size:15px;line-height:22px;color:${EMAIL.muted};">Tap the button to sign in on this device.</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
<td align="center" bgcolor="${EMAIL.button}" style="border-radius:8px;"><a href="${href}" target="_blank" style="display:inline-block;padding:12px 28px;font-family:${SANS};font-size:15px;line-height:20px;font-weight:600;color:${EMAIL.buttonText};text-decoration:none;border-radius:8px;">Sign in</a></td>
</tr></table>
<p style="margin:28px 0 0;font-family:${SANS};font-size:13px;line-height:20px;color:${EMAIL.muted};">The link signs you in on ${shownHost} and works once, within ${validity}. If you didn’t ask for it, you can ignore this email.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;

  const text = `Sign in to NITOR

Open this link to sign in:
${url}

It signs you in on ${host} and works once, within ${validity}.
If you didn’t ask for it, you can ignore this email.
`;

  return { subject: "Sign in to NITOR", html, text };
}

export const DEFAULT_SENDER = "NITOR <onboarding@resend.dev>";

/**
 * The sender as mail apps show it. AUTH_EMAIL_FROM wins, but a bare address
 * ("login@domain") gets the NITOR name, so the inbox never shows just an
 * address; a value with its own name ("Name <login@domain>") is kept. Blank
 * or missing falls back to DEFAULT_SENDER, since an empty sender would fail
 * every email.
 */
export function senderWithName(value: string | undefined): string {
  const sender = value?.trim();
  if (!sender) return DEFAULT_SENDER;
  return sender.includes("<") ? sender : `NITOR <${sender}>`;
}

/** Sends the email through Resend, as Auth.js's Resend provider does. */
export async function sendSignInEmail(
  {
    to,
    from,
    apiKey,
    url,
    maxAgeSeconds,
  }: {
    to: string;
    from: string;
    apiKey: string | undefined;
    url: string;
    maxAgeSeconds?: number;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const email = signInEmail({ url, maxAgeSeconds });
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to, ...email }),
  });
  // The body is Resend's own explanation (bad key, unverified sender…).
  // Auth.js logs it as "[auth][error] Error: Resend error: …" and redirects to
  // /signin?error=Configuration, where the page shows "couldn't be sent".
  if (!res.ok) throw new Error(`Resend error: ${res.status} ${await res.text()}`);
}
