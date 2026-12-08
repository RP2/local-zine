// Generates the monochrome PWA icons from a single vector description.
// Run with `npm run icons`. No image libraries or network access.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const INK = [26, 26, 26, 255];
const PAPER = [255, 255, 255, 255];
const SIZES = [192, 512];
const SCALE = 4;

function render(size) {
  const pixels = new Uint8Array(size * size * 4);
  const rect = (x0, y0, x1, y1, color) => {
    const left = Math.round(x0 * size);
    const top = Math.round(y0 * size);
    const right = Math.round(x1 * size);
    const bottom = Math.round(y1 * size);
    for (let y = top; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) {
        const index = (y * size + x) * 4;
        pixels.set(color, index);
      }
    }
  };

  rect(0, 0, 1, 1, PAPER);

  // Landscape sheet, four columns by two rows, matching the zine ratio.
  const width = 0.74;
  const height = width / (279.4 / 215.9);
  const left = (1 - width) / 2;
  const top = (1 - height) / 2;
  const right = left + width;
  const bottom = top + height;
  const border = 0.018;

  rect(left, top, right, top + border, INK);
  rect(left, bottom - border, right, bottom, INK);
  rect(left, top, left + border, bottom, INK);
  rect(right - border, top, right, bottom, INK);

  // Fold lines.
  const fold = 0.008;
  rect(
    (left + right) / 2 - fold / 2,
    top + border,
    (left + right) / 2 + fold / 2,
    bottom - border,
    INK,
  );
  rect(
    left + border,
    (top + bottom) / 2 - fold / 2,
    right - border,
    (top + bottom) / 2 + fold / 2,
    INK,
  );

  // The one cut: half the sheet width, centered on the vertical fold.
  const cut = 0.016;
  rect(
    left + width * 0.25,
    (top + bottom) / 2 - cut / 2,
    left + width * 0.75,
    (top + bottom) / 2 + cut / 2,
    INK,
  );

  return pixels;
}

function downsample(source, size) {
  const out = new Uint8Array(size * size * 4);
  const block = SCALE * SCALE;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const sum = [0, 0, 0, 0];
      for (let dy = 0; dy < SCALE; dy += 1) {
        for (let dx = 0; dx < SCALE; dx += 1) {
          const index = ((y * SCALE + dy) * size * SCALE + x * SCALE + dx) * 4;
          for (let channel = 0; channel < 4; channel += 1) {
            sum[channel] += source[index + channel];
          }
        }
      }
      const index = (y * size + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        out[index + channel] = Math.round(sum[channel] / block);
      }
    }
  }
  return out;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(pixels, size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(pixels.buffer, y * size * 4, size * 4).copy(
      raw,
      y * (size * 4 + 1) + 1,
    );
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

for (const size of SIZES) {
  const high = render(size * SCALE);
  const data = png(downsample(high, size), size);
  writeFileSync(join(outDir, `icon-${size}.png`), data);
  console.log(`public/icons/icon-${size}.png`);
}
