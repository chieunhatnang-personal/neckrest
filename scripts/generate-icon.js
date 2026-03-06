'use strict';
/**
 * Generates clock PNG icons with zero dependencies.
 * Uses only built-in Node.js modules: fs, path, zlib.
 */
const fs   = require('fs');
const path = require('path');
const zlib = require('zlib');

// ─── PNG encoder ──────────────────────────────────────────────────────────────
function buildCRCTable() {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c;
  }
  return t;
}
const CRC_TABLE = buildCRCTable();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf  = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(w, 0);
  ihdrData.writeUInt32BE(h, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // colour type: RGBA

  // One filter byte (0 = None) per scanline
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const d = y * (1 + w * 4) + 1 + x * 4;
      raw[d]     = rgba[s];
      raw[d + 1] = rgba[s + 1];
      raw[d + 2] = rgba[s + 2];
      raw[d + 3] = rgba[s + 3];
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdrData), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0))]);
}

// ─── Clock drawing ────────────────────────────────────────────────────────────
function drawClock(size) {
  const rgba = new Uint8Array(size * size * 4); // all transparent
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const R  = size / 2 - 1.5;

  function setPixel(x, y, r, g, b, a) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const i = (y * size + x) * 4;
    if (a > rgba[i + 3]) { rgba[i] = r; rgba[i+1] = g; rgba[i+2] = b; rgba[i+3] = a; }
  }

  function drawLine(x0, y0, x1, y1, r, g, b, a, w = 1) {
    const dx = x1 - x0, dy = y1 - y0;
    const steps = Math.ceil(Math.sqrt(dx*dx + dy*dy) * 4);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x0 + dx * t, py = y0 + dy * t;
      for (let ox = -(w >> 1); ox <= (w >> 1); ox++)
        for (let oy = -(w >> 1); oy <= (w >> 1); oy++)
          setPixel(px + ox, py + oy, r, g, b, a);
    }
  }

  // Fill circle: dark interior + orange rim
  const rimW = 1.5 * (size / 16);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
      const i = (y * size + x) * 4;
      if (dist <= R - rimW) {
        rgba[i] = 40; rgba[i+1] = 20; rgba[i+2] = 8; rgba[i+3] = 210;
      } else if (dist <= R) {
        const blend = Math.round(255 * (dist - (R - rimW)) / rimW);
        rgba[i] = 249; rgba[i+1] = 115; rgba[i+2] = 22; rgba[i+3] = Math.min(255, blend + 180);
      }
    }
  }

  // Scale factor relative to 16px base
  const s = size / 16;

  // Hour tick marks
  for (let h = 0; h < 12; h++) {
    const ang = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const major = h % 3 === 0;
    const r0 = major ? R - 4 * s : R - 3 * s;
    drawLine(
      cx + Math.cos(ang) * r0,   cy + Math.sin(ang) * r0,
      cx + Math.cos(ang) * (R - 1.5 * s), cy + Math.sin(ang) * (R - 1.5 * s),
      249, 115, 22, 255, Math.max(1, Math.round(major ? 2 * s : 1 * s))
    );
  }

  // Hour hand → ~10 o'clock
  const ha = (10 / 12) * Math.PI * 2 - Math.PI / 2;
  drawLine(cx, cy, cx + Math.cos(ha) * R * 0.45, cy + Math.sin(ha) * R * 0.45, 251, 146, 60, 255, Math.max(1, Math.round(2 * s)));

  // Minute hand → ~2 o'clock
  const ma = (2 / 12) * Math.PI * 2 - Math.PI / 2;
  drawLine(cx, cy, cx + Math.cos(ma) * R * 0.65, cy + Math.sin(ma) * R * 0.65, 251, 146, 60, 255, Math.max(1, Math.round(2 * s)));

  // Centre dot
  const dotR = Math.max(1, Math.round(s));
  for (let dy = -dotR; dy <= dotR; dy++)
    for (let dx = -dotR; dx <= dotR; dx++)
      if (dx*dx + dy*dy <= dotR*dotR)
        setPixel(cx + dx, cy + dy, 249, 115, 22, 255);

  return rgba;
}

// ─── Write files ──────────────────────────────────────────────────────────────
const assetsDir = path.resolve(__dirname, '..', 'assets');
if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

// 16px → tray icon, 32px → legacy, 256px → app icon for exe/installer
[16, 32, 256].forEach(size => {
  const pixels = drawClock(size);
  const png    = encodePNG(size, size, pixels);
  const name   = size === 16 ? 'tray-icon.png' : 'icon.png';
  fs.writeFileSync(path.join(assetsDir, name), png);
});

console.log('Icons generated in assets/');
