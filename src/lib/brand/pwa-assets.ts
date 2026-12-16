// Every PWA image the app references, in one place: layout.tsx (apple icon,
// startup images), manifest.ts (icons), the service worker (precache) and
// scripts/generate-icons.ts (what to draw) all read this list, and
// pwa-assets.test.ts checks each file exists in public/.
//
// The files carry the brand in their names (nitor-…) so a rebrand busts
// every cache, including iOS's, which keys on the URL.

export type PwaIcon = {
  src: string;
  size: number;
  /** "any": full-bleed basalt square, platforms mask it. "maskable": the
   * mark shrunk so it clears Android's 40% safe circle. */
  purpose: "any" | "maskable";
};

export const ICONS = {
  any192: { src: "/icons/nitor-192.png", size: 192, purpose: "any" },
  any512: { src: "/icons/nitor-512.png", size: 512, purpose: "any" },
  maskable512: { src: "/icons/nitor-maskable-512.png", size: 512, purpose: "maskable" },
  /** iOS Home Screen: opaque and full-bleed (iOS rounds the corners). */
  appleTouch: { src: "/icons/nitor-apple-touch-180.png", size: 180, purpose: "any" },
} as const satisfies Record<string, PwaIcon>;

export type Splash = {
  src: string;
  /** Image size in device pixels (portrait). */
  width: number;
  height: number;
  /** The screen it's for, in CSS pixels, and its pixel ratio. */
  deviceWidth: number;
  deviceHeight: number;
  ratio: number;
};

const splash = (width: number, height: number, ratio: number): Splash => ({
  src: `/icons/nitor-splash-${width}x${height}.png`,
  width,
  height,
  deviceWidth: width / ratio,
  deviceHeight: height / ratio,
  ratio,
});

/** iOS shows a startup image only on an exact media match, so each phone
 * size needs its own. */
export const SPLASHES: readonly Splash[] = [
  splash(1320, 2868, 3), // 16 Pro Max, 17 Pro Max
  splash(1290, 2796, 3), // 14 Pro Max, 15 Plus/Pro Max, 16 Plus
  splash(1260, 2736, 3), // Air
  splash(1206, 2622, 3), // 16 Pro, 17, 17 Pro
  splash(1179, 2556, 3), // 14 Pro, 15, 15 Pro, 16
  splash(1170, 2532, 3), // 12, 13, 14
  splash(828, 1792, 2), // XR, 11
];

export const splashMedia = (s: Splash) =>
  `(device-width: ${s.deviceWidth}px) and (device-height: ${s.deviceHeight}px) and (-webkit-device-pixel-ratio: ${s.ratio}) and (orientation: portrait)`;

/** What the service worker caches on install, so offline still has a face. */
export const PRECACHE: readonly string[] = ["/offline", ICONS.any192.src];

/** Every file in public/ this module promises exists. */
export const ALL_ASSET_PATHS: readonly string[] = [
  ...Object.values(ICONS).map((icon) => icon.src),
  ...SPLASHES.map((s) => s.src),
];
