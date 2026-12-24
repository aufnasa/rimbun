import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

// Rimbun app icon system.
//
// The sprout mark is the Tabler Icons "plant-2" glyph (MIT), matching the in-app
// header mark so the favicon, PWA icons and header share one identity. It sits
// on a gold gradient tile with a soft top-left light.
//
// Outputs:
//   apps/web/public/favicon.ico                 (16, 32, 48, 64)
//   apps/web/public/icons/favicon.svg           (rounded tile, vector)
//   apps/web/public/icons/favicon-16x16.png
//   apps/web/public/icons/favicon-32x32.png
//   apps/web/public/icons/apple-touch-icon.png  (180, full-bleed for iOS)
//   apps/web/public/icons/icon.svg              (full-bleed vector)
//   apps/web/public/icons/icon-192.png
//   apps/web/public/icons/icon-512.png
//   apps/web/public/icons/icon-maskable-192.png
//   apps/web/public/icons/icon-maskable-512.png

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC_DIR = path.join(ROOT, "apps", "web", "public");
const ICON_DIR = path.join(PUBLIC_DIR, "icons");

const INK = "#181A20";
const STROKE_WIDTH = 2.6;

// Tabler Icons "plant-2" (24x24 outline). The visible mark is 20 units wide and
// 15 units high; the transform below centers it inside the 512px tile.
const MARK_PATHS = [
  "M2 9a10 10 0 1 0 20 0",
  "M12 19a10 10 0 0 1 10 -10",
  "M2 9a10 10 0 0 1 10 10",
  "M12 4a9.7 9.7 0 0 1 2.99 7.5",
  "M9.01 11.5a9.7 9.7 0 0 1 2.99 -7.5",
];

const VARIANT = {
  favicon: { rounded: true, markScale: 16.5 },
  icon: { rounded: false, markScale: 16.5 },
  maskable: { rounded: false, markScale: 15.5 },
};

function markSvg(scale) {
  return `<g transform="translate(256 256) scale(${scale}) translate(-12 -11.5)" fill="none" stroke="${INK}" stroke-width="${STROKE_WIDTH}" stroke-linecap="round" stroke-linejoin="round">${MARK_PATHS.map((d) => `<path d="${d}"/>`).join("")}</g>`;
}

function iconSvg({ rounded, markScale }) {
  const tile = rounded
    ? `<rect x="16" y="16" width="480" height="480" rx="112" fill="url(#rimbun-gold)"/><rect x="16" y="16" width="480" height="480" rx="112" fill="url(#rimbun-glow)"/><rect x="17.5" y="17.5" width="477" height="477" rx="110.5" fill="none" stroke="#B88900" stroke-opacity="0.22" stroke-width="3"/>`
    : `<rect width="512" height="512" fill="url(#rimbun-gold)"/><rect width="512" height="512" fill="url(#rimbun-glow)"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" role="img" aria-label="Rimbun">
  <defs>
    <linearGradient id="rimbun-gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFE36E"/>
      <stop offset="0.48" stop-color="#FCD535"/>
      <stop offset="1" stop-color="#EFB917"/>
    </linearGradient>
    <radialGradient id="rimbun-glow" cx="0.28" cy="0.18" r="0.85">
      <stop offset="0" stop-color="#FFF7C7" stop-opacity="0.55"/>
      <stop offset="0.45" stop-color="#FFE88F" stop-opacity="0.12"/>
      <stop offset="1" stop-color="#F3C323" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${tile}
  ${markSvg(markScale)}
</svg>
`;
}

async function renderPng(svg, size) {
  return sharp(Buffer.from(svg), { density: 300 })
    .resize(size, size, { kernel: "lanczos3" })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

// ICO container with PNG-compressed 32-bit frames. Modern browsers and Windows
// Vista+ accept PNG frames; this mirrors what the previous favicon.ico used.
function createIco(frames) {
  const count = frames.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(count, 4);

  const entries = [];
  let offset = 6 + count * 16;
  for (const { size, data } of frames) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // colour count
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += data.length;
  }

  return Buffer.concat([header, ...entries, ...frames.map((frame) => frame.data)]);
}

mkdirSync(ICON_DIR, { recursive: true });

const faviconSvg = iconSvg(VARIANT.favicon);
const iconSvgSource = iconSvg(VARIANT.icon);
const maskableSvg = iconSvg(VARIANT.maskable);

// Vector sources for browsers and future redesigns.
writeFileSync(path.join(ICON_DIR, "favicon.svg"), faviconSvg);
writeFileSync(path.join(ICON_DIR, "icon.svg"), iconSvgSource);

// Rounded favicons: transparent corners for browser tabs and bookmarks.
writeFileSync(path.join(ICON_DIR, "favicon-16x16.png"), await renderPng(faviconSvg, 16));
writeFileSync(path.join(ICON_DIR, "favicon-32x32.png"), await renderPng(faviconSvg, 32));
writeFileSync(
  path.join(PUBLIC_DIR, "favicon.ico"),
  createIco(
    await Promise.all(
      [16, 32, 48, 64].map(async (size) => ({ size, data: await renderPng(faviconSvg, size) })),
    ),
  ),
);

// Apple adds its own rounded mask, so the touch icon must be full-bleed.
writeFileSync(path.join(ICON_DIR, "apple-touch-icon.png"), await renderPng(iconSvgSource, 180));

// PWA "any" icons are full-bleed and centred; maskable icons carry extra safe
// area so launchers can crop them to circles/squircles without losing the mark.
writeFileSync(path.join(ICON_DIR, "icon-192.png"), await renderPng(iconSvgSource, 192));
writeFileSync(path.join(ICON_DIR, "icon-512.png"), await renderPng(iconSvgSource, 512));
writeFileSync(path.join(ICON_DIR, "icon-maskable-192.png"), await renderPng(maskableSvg, 192));
writeFileSync(path.join(ICON_DIR, "icon-maskable-512.png"), await renderPng(maskableSvg, 512));

console.log("Generated favicon.ico, favicon.svg, icon.svg and PWA icons in apps/web/public/.");
