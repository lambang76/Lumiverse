const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function roundedRectSignedDist(x, y, halfSize, cornerR) {
  const ax = Math.abs(x) - (halfSize - cornerR);
  const ay = Math.abs(y) - (halfSize - cornerR);
  const ox = Math.max(ax, 0);
  const oy = Math.max(ay, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(ax, ay), 0) - cornerR;
}

function createIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const half = (size - 1) / 2;
  const badgeHalf = size * 0.46;
  const cornerR = size * 0.19;
  const outerR = size * 0.34;
  const innerR = size * 0.19;
  const aaWidth = Math.max(1.0, size * 0.015);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const dx = x - half;
      const dy = y - half;
      const bgSdf = roundedRectSignedDist(dx, dy, badgeHalf, cornerR);
      const bgCov = Math.max(0, Math.min(1, 0.5 - bgSdf / aaWidth));

      let r = 10;
      let g = 12;
      let b = 22;
      let a = Math.round(bgCov * 255);

      if (bgCov > 0) {
        const dist = Math.hypot(dx, dy);
        const t = (x + y) / (2 * size);

        // Dark radial subtle ambience inside squircle
        const amb = Math.max(0, 1 - dist / (size * 0.55));
        r = Math.round(10 + 18 * amb);
        g = Math.round(12 + 14 * amb);
        b = Math.round(24 + 34 * amb);

        // Gradient from cyan (#06b6d4) -> violet (#7c3aed) -> pink (#ec4899)
        let rr, rg, rb;
        if (t < 0.5) {
          const k = t * 2;
          rr = 6 + (124 - 6) * k;
          rg = 182 + (58 - 182) * k;
          rb = 212 + (237 - 212) * k;
        } else {
          const k = (t - 0.5) * 2;
          rr = 124 + (236 - 124) * k;
          rg = 58 + (72 - 58) * k;
          rb = 237 + (153 - 237) * k;
        }

        if (dist <= outerR + aaWidth && dist >= innerR - aaWidth) {
          const ringCov = Math.max(
            0,
            Math.min(1, (outerR - dist) / aaWidth + 0.5, (dist - innerR) / aaWidth + 0.5)
          );
          r = Math.round(r * (1 - ringCov) + rr * ringCov);
          g = Math.round(g * (1 - ringCov) + rg * ringCov);
          b = Math.round(b * (1 - ringCov) + rb * ringCov);
        } else if (dist < innerR * 0.55) {
          const dotCov = Math.max(0, Math.min(1, (innerR * 0.5 - dist) / aaWidth + 0.5));
          r = Math.round(r * (1 - dotCov) + 255 * dotCov);
          g = Math.round(g * (1 - dotCov) + 255 * dotCov);
          b = Math.round(b * (1 - dotCov) + 255 * dotCov);
        }
      }

      const px = rowStart + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw);

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function buildIcoFromPngs(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  const dirSize = 16 * entries.length;
  const dirBuffers = [];
  let offset = 6 + dirSize;

  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirBuffers.push(dir);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...entries.map((e) => e.png)]);
}

function main() {
  const outDir = path.resolve(__dirname, '..', 'build');
  fs.mkdirSync(outDir, { recursive: true });

  const sizes = [16, 32, 48, 64, 256];
  const entries = sizes.map((size) => ({ size, png: createIconPng(size) }));
  const iconPng = entries[entries.length - 1].png;
  const iconIco = buildIcoFromPngs(entries);

  fs.writeFileSync(path.join(outDir, 'icon.png'), iconPng);
  fs.writeFileSync(path.join(outDir, 'icon.ico'), iconIco);
  console.log(`Generated build/icon.png (${iconPng.length} bytes) & build/icon.ico (${iconIco.length} bytes)`);
}

main();
