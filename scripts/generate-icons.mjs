import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";

// CRC32 table for PNG chunks
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function renderIcon(size, maskable) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const safeScale = maskable ? 0.62 : 0.78;
  const radius = (size / 2) * (maskable ? 1.0 : 0.96);

  // Colors (Binance dark canvas + gold accent + green growth leaf)
  const bg = [11, 14, 17, 255];      // #0B0E11
  const card = [30, 35, 41, 255];    // #1E2329
  const gold = [252, 213, 53, 255];  // #FCD535
  const green = [14, 203, 129, 255]; // #0ECB81

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter type None
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const nx = (x - cx) / (size * safeScale * 0.5);
      const ny = (y - cy) / (size * safeScale * 0.5);

      let color = bg;

      // Rounded square surface
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      const corner = size * 0.22;
      const insideCard =
        maskable ||
        (dx <= radius - corner || dy <= radius - corner
          ? dx <= radius && dy <= radius
          : (dx - (radius - corner)) ** 2 + (dy - (radius - corner)) ** 2 <= corner ** 2);

      if (insideCard && !maskable) {
        color = card;
      }

      // Stylized Rimbun tree / growth bars mark
      // Gold canopy diamond/circle at top
      const canopyDist = (nx * 1.15) ** 2 + ((ny + 0.22) * 1.1) ** 2;
      // Two green lower leaf arcs / growth bars
      const leftBar = nx >= -0.62 && nx <= -0.26 && ny >= 0.15 && ny <= 0.65;
      const midBar = nx >= -0.18 && nx <= 0.18 && ny >= -0.05 && ny <= 0.65;
      const rightBar = nx >= 0.26 && nx <= 0.62 && ny >= -0.35 && ny <= 0.65;

      // Gold ascending arrow stem / trunk
      if (rightBar || midBar) {
        color = green;
      }
      if (leftBar) {
        color = green;
      }
      if (canopyDist <= 0.18 && ny <= 0.18) {
        color = gold;
      }
      // Accent ring on top-right bar peak
      if (nx >= 0.26 && nx <= 0.62 && ny >= -0.35 && ny <= -0.15) {
        color = gold;
      }

      raw[px] = color[0];
      raw[px + 1] = color[1];
      raw[px + 2] = color[2];
      raw[px + 3] = color[3];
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

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", deflateSync(raw)),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

const outDir = path.resolve("apps/web/public/icons");
mkdirSync(outDir, { recursive: true });

writeFileSync(path.join(outDir, "icon-192.png"), renderIcon(192, false));
writeFileSync(path.join(outDir, "icon-512.png"), renderIcon(512, false));
writeFileSync(path.join(outDir, "icon-maskable-512.png"), renderIcon(512, true));

console.log("Generated PWA icons in apps/web/public/icons/");
