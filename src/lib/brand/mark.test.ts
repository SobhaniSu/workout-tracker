import { describe, expect, it } from "vitest";
import { MARK, markBounds, markPath, type MarkCut, type Polygon } from "./mark";

const CUTS: MarkCut[] = ["master", "icon", "favicon"];

const bounds = (polygon: Polygon) => {
  const xs = polygon.map(([x]) => x);
  const ys = polygon.map(([, y]) => y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

/** Shoelace area: its sign is the winding direction. */
const signedArea = (polygon: Polygon) =>
  polygon.reduce((sum, [x, y], i) => {
    const [nx, ny] = polygon[(i + 1) % polygon.length];
    return sum + x * ny - nx * y;
  }, 0) / 2;

describe.each(CUTS)("the %s cut", (cut) => {
  // mark.ts orders each cut: left stem, diagonal, tall right stem, its head
  // serif, foot serif.
  const [leftStem, diagonal, tallStem, headSerif, footSerif] = MARK[cut].map(bounds);
  const all = markBounds(cut);

  it("lies on the 100-grid", () => {
    for (const [x, y] of MARK[cut].flat()) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(100);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(100);
    }
  });

  it("draws as 5 closed subpaths, wound one way so nonzero fill is their union", () => {
    const subpaths = markPath(cut).match(/M[^MZ]*Z/g) ?? [];
    expect(subpaths).toHaveLength(5);
    expect(subpaths.join("")).toBe(markPath(cut));
    subpaths.forEach((d, i) => expect(d.split("L")).toHaveLength(MARK[cut][i].length));
    const directions = new Set(MARK[cut].map((p) => Math.sign(signedArea(p))));
    expect(directions.size).toBe(1);
  });

  it("is an I longa: the tall stem is the right-most stroke and rises above the cap line", () => {
    // Highest: the tall stem reaches the top of the mark, above the cap line
    // that the left stem and diagonal share.
    expect(tallStem.minY).toBe(all.minY);
    expect(tallStem.minY).toBeLessThan(leftStem.minY);
    expect(tallStem.minY).toBeLessThan(diagonal.minY);
    // Right-most: every other stroke sits to its left (its serif overhangs it).
    for (const other of [leftStem, diagonal, footSerif]) {
      expect(other.maxX).toBeLessThanOrEqual(tallStem.maxX);
      expect(other.minX).toBeLessThan(tallStem.minX);
    }
    // Serifs: at the head of the tall stem (top-right) and the left foot.
    expect(headSerif.minY).toBe(tallStem.minY);
    expect(headSerif.maxX).toBe(all.maxX);
    expect(footSerif.maxY).toBe(all.maxY);
    expect(footSerif.minX).toBe(all.minX);
  });
});

describe("the maskable icon", () => {
  // Mirrors MASKABLE_SCALE in scripts/generate-icons.ts, which derives it and
  // asserts the same; the script can't be imported here because it writes
  // files. pwa-assets.test.ts checks the generated PNG's pixels too.
  const MASKABLE_SCALE = 0.85;
  const SAFE_RADIUS = 40; // 40% of the icon, on the 100-grid

  it("keeps every point of the icon cut inside the safe circle", () => {
    for (const [x, y] of MARK.icon.flat()) {
      expect(Math.hypot(x - 50, y - 50) * MASKABLE_SCALE).toBeLessThan(SAFE_RADIUS);
    }
  });

  it("would not fit unscaled, so the scale is doing work", () => {
    const farthest = Math.max(...MARK.icon.flat().map(([x, y]) => Math.hypot(x - 50, y - 50)));
    expect(farthest).toBeGreaterThan(SAFE_RADIUS);
  });
});
