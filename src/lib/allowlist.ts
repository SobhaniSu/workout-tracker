// Single-user allowlist check. Tolerant of how env values get pasted into
// hosting dashboards (stray whitespace, surrounding quotes, mixed case),
// strict about everything else: an empty or missing allowlist allows no one.
export function normalizeEmail(raw: string | null | undefined): string {
  return (raw ?? "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim()
    .toLowerCase();
}

export function isAllowedEmail(
  email: string | null | undefined,
  allowedRaw: string | null | undefined,
): boolean {
  const allowed = normalizeEmail(allowedRaw);
  const candidate = normalizeEmail(email);
  return allowed.length > 0 && candidate === allowed;
}
