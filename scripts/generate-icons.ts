// Generates every PWA image (app icons, iOS splashes) and src/app/favicon.ico
// from the I longa geometry, with zero dependencies: the mark's polygons are
// filled with 4×4 supersampling and encoded as raw PNG via node:zlib. What to
// draw comes from src/lib/brand/pwa-assets.ts. Run from the repo root after
// editing the mark:
//   npx tsx scripts/generate-icons.ts
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BRAND } from "../src/lib/brand/colors";
import { MARK, markBounds, type MarkCut, type Polygon } from "../src/lib/brand/mark";
import { ICONS, SPLASHES } from "../src/lib/brand/pwa-assets";

type Rgb = readonly [r: number, g: number, b: number];

function rgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 0xff, n & 0xff];
}

const BASALT = rgb(BRAND.basalt);
const BRONZE = rgb(BRAND.bronze);

// ── Minimal PNG encoder ───────────────────────────────────────────────

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set([...type].map((c) => c.charCodeAt(0)), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const raw = new Uint8Array(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter: none
    raw.set(
      rgba.subarray(y * width * 4, (y + 1) * width * 4),
      y * (width * 4 + 1) + 1,
    );
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

// ── ICO container ─────────────────────────────────────────────────────

/** An ICO whose entries are PNG payloads, which every current browser reads. */
function encodeIco(images: { size: number; png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, entry); // 0 means 256
    header.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    // Bytes 2–3: palette colours and reserved, both 0 (alloc zero-fills).
    header.writeUInt16LE(1, entry + 4); // planes
    header.writeUInt16LE(32, entry + 6); // bits per pixel
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.png)]);
}

// ── Drawing ───────────────────────────────────────────────────────────

type Canvas = { width: number; height: number; data: Uint8Array };
type Box = { minX: number; minY: number; maxX: number; maxY: number };

/** A canvas filled with `fill`, or fully transparent without one. */
function canvas(width: number, height: number, fill?: Rgb): Canvas {
  const data = new Uint8Array(width * height * 4);
  if (fill) {
    for (let i = 0; i < width * height; i++) data.set([...fill, 255], i * 4);
  }
  return { width, height, data };
}

const SAMPLES = 4; // per axis: 16 samples a pixel

/**
 * Composites `color` (source-over) wherever `inside` holds, in pixel
 * coordinates, anti-aliased by 4×4 supersampling. Only pixels touching `box`
 * are visited, which keeps the 4-megapixel splashes fast.
 */
function paint(c: Canvas, color: Rgb, box: Box, inside: (x: number, y: number) => boolean) {
  const x0 = Math.max(0, Math.floor(box.minX));
  const x1 = Math.min(c.width, Math.ceil(box.maxX));
  const y0 = Math.max(0, Math.floor(box.minY));
  const y1 = Math.min(c.height, Math.ceil(box.maxY));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      let hits = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          if (inside(x + (sx + 0.5) / SAMPLES, y + (sy + 0.5) / SAMPLES)) hits++;
        }
      }
      if (hits === 0) continue;
      const a = hits / (SAMPLES * SAMPLES);
      const i = (y * c.width + x) * 4;
      const below = c.data[i + 3] / 255;
      const out = a + below * (1 - a);
      for (let k = 0; k < 3; k++) {
        c.data[i + k] = Math.round((color[k] * a + c.data[i + k] * below * (1 - a)) / out);
      }
      c.data[i + 3] = Math.round(out * 255);
    }
  }
}

/** Nonzero winding number of `polygon` around (x, y). */
function winding(polygon: Polygon, x: number, y: number): number {
  let w = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [ax, ay] = polygon[i];
    const [bx, by] = polygon[(i + 1) % polygon.length];
    const side = (bx - ax) * (y - ay) - (x - ax) * (by - ay);
    if (ay <= y) {
      if (by > y && side > 0) w++;
    } else if (by <= y && side < 0) {
      w--;
    }
  }
  return w;
}

/** Where the 100-grid lands: grid (gx, gy) → pixel (x + unit·gx, y + unit·gy). */
type Placement = { x: number; y: number; unit: number };

/** The grid's 100-box of `boxSize` pixels, centred on (cx, cy). Centring the
 * box, not the mark's bounds, keeps the optical offset drawn into each cut. */
const centred = (cx: number, cy: number, boxSize: number): Placement => ({
  x: cx - boxSize / 2,
  y: cy - boxSize / 2,
  unit: boxSize / 100,
});

/** Fills the union of the cut's polygons in bronze. */
function drawMark(c: Canvas, cut: MarkCut, at: Placement) {
  const polygons = MARK[cut];
  const b = markBounds(cut);
  const box = {
    minX: at.x + at.unit * b.minX,
    minY: at.y + at.unit * b.minY,
    maxX: at.x + at.unit * b.maxX,
    maxY: at.y + at.unit * b.maxY,
  };
  paint(c, BRONZE, box, (px, py) => {
    const gx = (px - at.x) / at.unit;
    const gy = (py - at.y) / at.unit;
    return polygons.some((polygon) => winding(polygon, gx, gy) !== 0);
  });
}

// ── Images ────────────────────────────────────────────────────────────

// Android may mask a maskable icon to any shape; only the circle of radius
// 40% about the centre is guaranteed visible. Shrink the icon cut about the
// centre so its farthest corner (the foot serif's) sits 3 grid units inside
// that circle, rounded down to two decimals: 0.85 for the current geometry.
const SAFE_RADIUS = 40;
const SAFE_CLEARANCE = 3;
const farthest = Math.max(...MARK.icon.flat().map(([x, y]) => Math.hypot(x - 50, y - 50)));
const MASKABLE_SCALE = Math.floor(((SAFE_RADIUS - SAFE_CLEARANCE) / farthest) * 100) / 100;

for (const [x, y] of MARK.icon.flat()) {
  if (Math.hypot(x - 50, y - 50) * MASKABLE_SCALE > SAFE_RADIUS) {
    throw new Error(`Maskable icon: mark point (${x}, ${y}) falls outside the safe circle`);
  }
}

/** Opaque, full-bleed basalt square with the icon cut on the 100-grid (as
 * docs/brand/ilonga-icon.svg, without its preview corner: platforms mask). */
function appIcon(size: number, scale = 1): Buffer {
  const c = canvas(size, size, BASALT);
  drawMark(c, "icon", centred(size / 2, size / 2, size * scale));
  return encodePng(size, size, c.data);
}

/** Basalt screen with the master mark centred, its box 30% of the width.
 * No text: there's no font renderer here. */
function splash(width: number, height: number): Buffer {
  const c = canvas(width, height, BASALT);
  drawMark(c, "master", centred(width / 2, height / 2, width * 0.3));
  return encodePng(width, height, c.data);
}

const TILE_CORNER = 0.2237; // ilonga-favicon.svg: rx 22.37 on 100

/** Favicon cut on a basalt rounded tile, transparent outside the tile. */
function faviconPng(size: number): Buffer {
  const c = canvas(size, size);
  const r = size * TILE_CORNER;
  paint(c, BASALT, { minX: 0, minY: 0, maxX: size, maxY: size }, (x, y) => {
    const dx = Math.max(r - x, x - (size - r), 0);
    const dy = Math.max(r - y, y - (size - r), 0);
    return dx * dx + dy * dy <= r * r;
  });
  drawMark(c, "favicon", centred(size / 2, size / 2, size));
  return encodePng(size, size, c.data);
}

// ── Output ────────────────────────────────────────────────────────────

const root = process.cwd();
const written: string[] = [];

function write(path: string, bytes: Buffer) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
  written.push(path.slice(root.length + 1));
}

const publicPath = (src: string) => join(root, "public", src);

for (const icon of [ICONS.any192, ICONS.any512, ICONS.appleTouch]) {
  write(publicPath(icon.src), appIcon(icon.size));
}
write(publicPath(ICONS.maskable512.src), appIcon(ICONS.maskable512.size, MASKABLE_SCALE));

for (const s of SPLASHES) write(publicPath(s.src), splash(s.width, s.height));

write(
  join(root, "src", "app", "favicon.ico"),
  encodeIco([16, 32, 48].map((size) => ({ size, png: faviconPng(size) }))),
);

console.log(`Maskable scale ${MASKABLE_SCALE} (farthest point ${farthest.toFixed(2)} of ${SAFE_RADIUS})`);
console.log(`Generated ${written.length} files:\n  ${written.join("\n  ")}`);
