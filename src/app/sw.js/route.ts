// The service worker, served as a route so the app version is inlined at
// request time: every deploy yields a byte-different worker, which is the
// update trigger. Strategy (deliberately small):
//   static assets → cache-first · API/actions → network-only ·
//   navigations → network-first with the /offline fallback.
// Updates activate on next launch, or via the in-app toast — never mid-set.
import { PRECACHE } from "@/lib/brand/pwa-assets";
import { APP_VERSION } from "@/lib/version";

export const dynamic = "force-dynamic";

// The "wt-" cache prefix is plumbing and keeps its pre-NITOR name; activate
// deletes every cache but the current one, so old versions still go.
const worker = /* js */ `
const CACHE = "wt-${APP_VERSION}";
const PRECACHE = ${JSON.stringify(PRECACHE)};

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // network-only

  const isStatic =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    request.destination === "font";

  if (isStatic) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
            return response;
          }),
      ),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match("/offline").then((cached) => cached || Response.error()),
      ),
    );
  }
});
`;

export async function GET() {
  return new Response(worker, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
