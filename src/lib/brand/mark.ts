// The NITOR mark — the I longa: a Roman capital N whose right stem rises a
// third above the cap line. Geometry on a 100-unit grid, already placed in
// its 0–100 box. One source for the React <Mark> and scripts/generate-icons.ts
// (docs/brand/*.svg are the same drawings, kept for designers).

export type Point = readonly [x: number, y: number];
export type Polygon = readonly Point[];

/** The drawings differ in weight: heavier cuts survive smaller sizes. */
export type MarkCut = "master" | "icon" | "favicon";

const rect = (x: number, y: number, w: number, h: number): Polygon => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

const place = (polygons: Polygon[], map: (p: Point) => Point): Polygon[] =>
  polygons.map((polygon) => polygon.map(map));

// Each cut: left stem, diagonal, tall right stem, its head serif, foot serif.

/** Master drawing (stem 6, diagonal 13): headers and large uses. */
const MASTER = place(
  [
    rect(22, 30, 6, 48),
    [
      [22, 30],
      [35, 30],
      [78, 78],
      [65, 78],
    ],
    rect(72, 14, 6, 64),
    rect(67, 14, 16, 2.5),
    rect(17, 75.5, 16, 2.5),
  ],
  ([x, y]) => [x - 3, y + 4],
);

/** Icon cut (stems 7, diagonal 14, serifs 3): app icons 120 px and up. */
const ICON = place(
  [
    rect(24, 38, 7, 40),
    [
      [24, 38],
      [38, 38],
      [76, 78],
      [62, 78],
    ],
    rect(69, 22, 7, 56),
    rect(64, 22, 17, 3),
    rect(19, 75, 17, 3),
  ],
  ([x, y]) => [x - 2, y],
);

/** Favicon cut (stems 10, diagonal 17, serifs 4), scaled 1.1: 16–48 px.
 * Its raw drawing is the icon cut's before that cut's −2 shift, so it scales
 * about x = 52 to keep the same slight left set (centre 47.8, like the icon
 * cut's 48); the first SVG scaled about 48, which set it 2 units right. */
const FAVICON = place(
  [
    rect(24, 38, 10, 40),
    [
      [24, 38],
      [41, 38],
      [76, 78],
      [59, 78],
    ],
    rect(66, 22, 10, 56),
    rect(61, 22, 20, 4),
    rect(19, 74, 20, 4),
  ],
  ([x, y]) => [50 + 1.1 * (x - 52), 50 + 1.1 * (y - 50)],
);

export const MARK: Record<MarkCut, readonly Polygon[]> = {
  master: MASTER,
  icon: ICON,
  favicon: FAVICON,
};

/** Bounding box of a cut, for centring and scaling (e.g. the maskable icon). */
export function markBounds(cut: MarkCut) {
  const points = MARK[cut].flat();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

/** SVG path data for a cut: one closed subpath per polygon. */
export function markPath(cut: MarkCut): string {
  return MARK[cut]
    .map((polygon) => `M${polygon.map(([x, y]) => `${round(x)} ${round(y)}`).join("L")}Z`)
    .join("");
}
