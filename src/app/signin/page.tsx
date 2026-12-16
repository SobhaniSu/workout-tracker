import { MailCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { Mark, Wordmark } from "@/components/brand/mark";
import { isAuthBypassed } from "@/lib/auth-mode";
import { requestMagicLink } from "./actions";

export const metadata: Metadata = { title: "Sign in" };

// Distinct, plain-language messages per failure so the cause is visible on
// the page. Details (e.g. the email provider's response) stay in server logs.
function errorMessage(type: string): string {
  switch (type) {
    case "AccessDenied":
      return "This email isn’t authorized for this app.";
    case "Verification":
      return "That sign-in link has expired or was already used. Request a new one.";
    default:
      // Configuration errors and email-provider refusals both land here.
      return "The sign-in email couldn’t be sent. The server’s email or sign-in settings need attention.";
  }
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { sent, error } = await searchParams;
  // The chrome is hidden here, so a signed-in visitor (an old or reused magic
  // link lands on /signin?error=Verification) needs a way back in. The catch
  // keeps this page working as Auth.js's error page when its config is
  // broken. The local bypass shows the form, so the page can still be seen.
  const signedIn =
    !isAuthBypassed() && Boolean((await auth().catch(() => null))?.user);

  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-sm flex-col items-center justify-center text-center">
      <Mark size={48} className="text-accent" />
      {/* The wordmark names the page (role="img", "NITOR"). Its negative
          margin cancels the tracking after the last letter, so the letters,
          not the box, sit centred under the mark. */}
      <h1 className="mt-3 text-3xl leading-none">
        <Wordmark className="-mr-[0.14em]" />
      </h1>
      <p className="mt-2 text-sm text-fg-muted">NEE-tor · Latin, I push against</p>

      {signedIn ? (
        <div className="mt-6 w-full space-y-3">
          <p className="text-sm text-fg-muted">You’re already signed in.</p>
          <Link
            href="/"
            className="block w-full rounded-field bg-accent py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover"
          >
            Continue to Today
          </Link>
        </div>
      ) : sent ? (
        <div className="mt-6 w-full rounded-card border border-border bg-surface p-6">
          <MailCheck className="mx-auto size-6 text-success" />
          <p className="mt-3 text-sm font-medium">Check your email</p>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">
            A sign-in link is on its way. Open it on this device and you’ll be
            signed in for 90 days.
          </p>
        </div>
      ) : (
        <>
          {error && (
            <p
              role="alert"
              className="mt-4 w-full rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
            >
              {errorMessage(error)}
            </p>
          )}
          <form className="mt-6 w-full space-y-2" action={requestMagicLink}>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              className="w-full rounded-field border border-border bg-surface px-4 py-2.5 text-center outline-none placeholder:text-fg-subtle focus:border-fg-muted md:text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-field bg-accent py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover"
            >
              Email me a sign-in link
            </button>
          </form>
        </>
      )}
    </div>
  );
}
