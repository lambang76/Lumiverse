const zlib = require('zlib');
const { nativeImage } = require('electron');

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

/**
 * Generates a crisp luminous neon-ring PNG icon in memory with zero external assets.
 */
function createAppIcon(size = 32) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const outerR = size * 0.45;
  const innerR = size * 0.24;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const t = (x + y) / (2 * size);

      // Gradient from cyan (#06b6d4) -> violet (#7c3aed) -> pink (#ec4899)
      let r, g, b;
      if (t < 0.5) {
        const k = t * 2;
        r = Math.round(6 + (124 - 6) * k);
        g = Math.round(182 + (58 - 182) * k);
        b = Math.round(212 + (237 - 212) * k);
      } else {
        const k = (t - 0.5) * 2;
        r = Math.round(124 + (236 - 124) * k);
        g = Math.round(58 + (72 - 58) * k);
        b = Math.round(237 + (153 - 237) * k);
      }

      let alpha = 0;
      if (dist <= outerR && dist >= innerR) {
        const edgeFade = Math.min(1, (outerR - dist) * 1.4, (dist - innerR) * 1.4);
        alpha = Math.max(0, Math.min(255, Math.round(edgeFade * 255)));
      } else if (dist < innerR * 0.65) {
        // Subtle glowing center music dot
        const dotFade = Math.max(0, 1 - dist / (innerR * 0.65));
        alpha = Math.round(dotFade * 220);
        r = 255;
        g = 255;
        b = 255;
      }

      const px = rowStart + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = alpha;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);

  return nativeImage.createFromBuffer(png);
}

module.exports = { createAppIcon };
