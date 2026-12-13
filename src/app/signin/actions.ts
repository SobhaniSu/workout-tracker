"use server";

// Magic-link request. When signIn() runs from a server action, Auth.js
// re-throws its errors instead of redirecting, so without this catch every
// failure (wrong email, email service refusing to send, misconfiguration)
// collapses into Next's generic "This page couldn't load". Here each failure
// lands back on /signin with a typed error the page can explain. The full
// error, including the email provider's own message, goes to the server log.
import { AuthError } from "next-auth";
import { redirect, unstable_rethrow } from "next/navigation";
import { signIn } from "@/auth";

export async function requestMagicLink(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  try {
    await signIn("resend", { email, redirectTo: "/" });
  } catch (error) {
    // Success is also a throw: signIn redirects to the "check your email"
    // page via Next's internal redirect error, which must pass through.
    unstable_rethrow(error);
    console.error("[signin] magic-link request failed:", error);
    const type = error instanceof AuthError ? error.type : "EmailSignInError";
    redirect(`/signin?error=${encodeURIComponent(type)}`);
  }
}
