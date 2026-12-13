// The local-development sign-in bypass, in one place so the proxy and the
// data-access layer can never disagree about it. Pure env check (edge-safe).
// It cannot engage in a production build, whatever the env says.
export function isAuthBypassed(): boolean {
  return (
    process.env.AUTH_DISABLED === "1" && process.env.NODE_ENV !== "production"
  );
}
