// Generates all PWA image assets with zero dependencies (raw PNG encoding
// via node:zlib). Placeholder branding by design: one monochrome dumbbell
// glyph on the app background — rerun after editing to replace everything.
//   npx tsx scripts/generate-icons.ts
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BG = { r: 0x0a, g: 0x0a, b: 0x0c };
const FG = { r: 0x6e, g: 0x79, b: 0xf7 }; // iris accent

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

// ── Drawing ───────────────────────────────────────────────────────────

type Canvas = { width: number; height: number; data: Uint8Array };

function canvas(width: number, height: number): Canvas {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = BG.r;
    data[i * 4 + 1] = BG.g;
    data[i * 4 + 2] = BG.b;
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

/** Rounded rectangle with 2x supersampled edges for smooth corners. */
function roundedRect(
  c: Canvas,
  cx: number,
  cy: number,
  w: number,
  h: number,
  radius: number,
  color = FG,
) {
  const x0 = cx - w / 2;
  const y0 = cy - h / 2;
  const inside = (px: number, py: number) => {
    const dx = Math.max(x0 + radius - px, px - (x0 + w - radius), 0);
    const dy = Math.max(y0 + radius - py, py - (y0 + h - radius), 0);
    return (
      px >= x0 && px <= x0 + w && py >= y0 && py <= y0 + h &&
      dx * dx + dy * dy <= radius * radius
    );
  };
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(c.width - 1, Math.ceil(x0 + w));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(c.height - 1, Math.ceil(y0 + h));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let coverage = 0;
      for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        if (inside(x + ox, y + oy)) coverage += 0.25;
      }
      if (coverage === 0) continue;
      const i = (y * c.width + x) * 4;
      c.data[i] = Math.round(c.data[i] * (1 - coverage) + color.r * coverage);
      c.data[i + 1] = Math.round(c.data[i + 1] * (1 - coverage) + color.g * coverage);
      c.data[i + 2] = Math.round(c.data[i + 2] * (1 - coverage) + color.b * coverage);
    }
  }
}

/** The mark: a horizontal dumbbell — bar, two inner plates, two outer plates. */
function drawDumbbell(c: Canvas, cx: number, cy: number, scale: number) {
  const bar = { w: 0.92 * scale, h: 0.10 * scale };
  const inner = { w: 0.13 * scale, h: 0.52 * scale, offset: 0.28 * scale };
  const outer = { w: 0.11 * scale, h: 0.36 * scale, offset: 0.43 * scale };
  roundedRect(c, cx, cy, bar.w, bar.h, bar.h / 2);
  for (const side of [-1, 1]) {
    roundedRect(c, cx + side * inner.offset, cy, inner.w, inner.h, inner.w / 2.5);
    roundedRect(c, cx + side * outer.offset, cy, outer.w, outer.h, outer.w / 2.5);
  }
}

function icon(size: number, glyphRatio: number): Buffer {
  const c = canvas(size, size);
  drawDumbbell(c, size / 2, size / 2, size * glyphRatio);
  return encodePng(size, size, c.data);
}

function splash(width: number, height: number): Buffer {
  const c = canvas(width, height);
  drawDumbbell(c, width / 2, height / 2, Math.min(width, height) * 0.28);
  return encodePng(width, height, c.data);
}

// ── Output ────────────────────────────────────────────────────────────

const dir = join(process.cwd(), "public", "icons");
mkdirSync(dir, { recursive: true });

writeFileSync(join(dir, "icon-192.png"), icon(192, 0.62));
writeFileSync(join(dir, "icon-512.png"), icon(512, 0.62));
// Maskable: glyph inside the 80% safe zone.
writeFileSync(join(dir, "icon-maskable-512.png"), icon(512, 0.46));
writeFileSync(join(dir, "apple-touch-icon.png"), icon(180, 0.62));

// iOS splash screens — current common iPhone sizes (pragmatic subset).
const SPLASHES: [string, number, number][] = [
  ["splash-1179x2556.png", 1179, 2556], // 14/15/16 Pro
  ["splash-1290x2796.png", 1290, 2796], // 14/15/16 Pro Max / Plus
  ["splash-1170x2532.png", 1170, 2532], // 12/13/14
  ["splash-828x1792.png", 828, 1792], // 11 / XR / SE-class
];
for (const [name, w, h] of SPLASHES) {
  writeFileSync(join(dir, name), splash(w, h));
}

console.log(`Generated ${4 + SPLASHES.length} assets in public/icons/`);
