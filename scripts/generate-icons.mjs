// Vykreslí pixelové PNG ikony pro PWA (192 a 512 px, varianty maskable + apple-touch-icon).
// Spuštění: `npm run icons`. Výstup: public/icons/*.png. Bez závislostí – PNG se
// zapisuje ručně (zlib + CRC32 jsou součástí Node.js).

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'icons');

/* ------------------------------ PNG zápis ------------------------------ */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function encodePng(width, height, pixels) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filtr: none
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ------------------------------ Kreslení ------------------------------ */

function hex(color) {
  return [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
}

// Pixelová předloha 32 × 32 podle public/favicon.svg (tvar: 1 jednotka = 1 pixel).
const SPRITE = 32;
const RECTS = [
  ['#140A0B', 0, 0, 32, 32],
  ['#1E1314', 2, 2, 28, 28],
  ['#3A2628', 2, 2, 28, 2],
  ['#0B0506', 2, 28, 28, 2],
  ['#4A3133', 6, 6, 3, 20],
  ['#4A3133', 14.5, 6, 3, 20],
  ['#4A3133', 23, 6, 3, 20],
  ['#FF5A5E', 4, 9, 7, 5],
  ['#FFD166', 12.5, 17, 7, 5],
  ['#4FE0C0', 21, 11, 7, 5],
  ['#FF9A9C', 4, 9, 7, 1],
  ['#FFE6A6', 12.5, 17, 7, 1],
  ['#9BF2DF', 21, 11, 7, 1],
].map(([color, x, y, w, h]) => ({ color: hex(color), x, y, w, h }));

// Čistší varianta bez vnějšího rámečku pro „any“ ikonu (pozadí dopočítá maska).
const RECTS_PLAIN = RECTS.slice(3);

function drawIcon(size, { maskable = false } = {}) {
  const pixels = Buffer.alloc(size * size * 4);
  const bg = hex('#140A0B');
  for (let i = 0; i < size * size; i += 1) {
    pixels[i * 4] = bg[0];
    pixels[i * 4 + 1] = bg[1];
    pixels[i * 4 + 2] = bg[2];
    pixels[i * 4 + 3] = 255;
  }

  const rects = maskable ? RECTS_PLAIN : RECTS;
  // U maskable ikony držíme kresbu v bezpečné zóně (střed 60 % plochy).
  const scale = (size * (maskable ? 0.56 : 0.8)) / SPRITE;
  const offset = (size - SPRITE * scale) / 2;

  for (const rect of rects) {
    const x0 = Math.round(offset + rect.x * scale);
    const y0 = Math.round(offset + rect.y * scale);
    const x1 = Math.round(offset + (rect.x + rect.w) * scale);
    const y1 = Math.round(offset + (rect.y + rect.h) * scale);
    for (let y = Math.max(0, y0); y < Math.min(size, y1); y += 1) {
      for (let x = Math.max(0, x0); x < Math.min(size, x1); x += 1) {
        const i = (y * size + x) * 4;
        pixels[i] = rect.color[0];
        pixels[i + 1] = rect.color[1];
        pixels[i + 2] = rect.color[2];
        pixels[i + 3] = 255;
      }
    }
  }
  return encodePng(size, size, pixels);
}

mkdirSync(OUT, { recursive: true });
const outputs = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-192.png', 192, true],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, false],
];
for (const [name, size, maskable] of outputs) {
  writeFileSync(join(OUT, name), drawIcon(size, { maskable }));
  console.log(`public/icons/${name} (${size}×${size}${maskable ? ', maskable' : ''})`);
}
