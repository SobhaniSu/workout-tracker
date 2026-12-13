// Neon's free tier suspends idle compute. Waking it can take longer than
// Prisma's default 5-second connect timeout, which surfaces as P1001
// ("Can't reach database server") on the first request after a pause —
// observed in real use. Give connections 15 seconds unless the URL already
// sets its own connect_timeout.
export function withConnectTimeout(
  url: string | undefined,
  seconds = 15,
): string | undefined {
  if (!url) return url;
  try {
    const parsed = new URL(url);
    if (!parsed.protocol.startsWith("postgres")) return url;
    if (parsed.searchParams.has("connect_timeout")) return url;
    parsed.searchParams.set("connect_timeout", String(seconds));
    return parsed.toString();
  } catch {
    return url; // not a parseable URL: let Prisma report it as-is
  }
}
