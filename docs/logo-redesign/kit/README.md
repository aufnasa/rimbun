# Rimbun logo kit — v1.0

**Final mark:** Projection R (letterform) · **Wordmark:** Figtree Bold, outlined, with the gold seed dot.
**Status:** final kit files; app icon assets are not swapped into the app yet. Drop-in web icons are in [web/](web/).

![Usage guide](usage-guide.png)

## What this kit answers

- **Design:** a calm, safe logo for Rimbun, a tracking app — the R holds a leaf counter and a rising projection line; the gold tile stays.
- **Critique:** the current stock sprout and unmodified wordmark scored 27/50; see [critique.md](critique.md) and [critique.png](critique.png).
- **Wordmark directions:** Product (Figtree, chosen), Editorial (Playfair), Soft (Nunito Sans lowercase); see [wordmark-directions.png](wordmark-directions.png).
- **Assets:** favicon, app icon, one-colour versions and other lockups; plus the one-page usage guide ([usage-guide.png](usage-guide.png) / [usage-guide.pdf](usage-guide.pdf)).

## Files

### Masters

| File | Use |
| --- | --- |
| [rimbun-symbol.svg](rimbun-symbol.svg) | Forest R + projection line on transparent; master symbol |
| [rimbun-symbol-small.svg](rimbun-symbol-small.svg) | Simplified R without projection line; favicon/small-size source |
| [rimbun-lockup-horizontal.svg](rimbun-lockup-horizontal.svg) | Full-colour horizontal lockup; outlined wordmark |
| [rimbun-lockup-stacked.svg](rimbun-lockup-stacked.svg) | Full-colour stacked lockup; outlined wordmark |
| [src/](src/) | Source masters: app icon, favicon, one-colour lockup |
| [../rimbun-logo-kit.figcraft](../rimbun-logo-kit.figcraft) | Editable FigCraft source — critique, wordmark directions, usage guide |

### One-colour

[one-colour/](one-colour/) contains black, white and forest versions of the symbol and horizontal lockup, as SVG + PNG:

- `rimbun-symbol-{black,white,forest}.svg` and `-512.png`
- `rimbun-lockup-{black,white,forest}.svg` and `-1200.png`
- `rimbun-symbol-square.svg` / `-512.png` (avatar/social square)

### Web icons (drop-in names)

[web/](web/) uses the app’s existing filenames:

- `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`, `icon-1024.png`
- `apple-touch-icon.png` (180)
- `favicon.svg`, `favicon-16x16.png`, `favicon-32x32.png`, `favicon-48x48.png`, `favicon.ico`
- `manifest.webmanifest`, `head-snippet.html`

To install: copy `web/icon-*.png`, `web/apple-touch-icon.png` and `web/favicon*.png|svg` into `apps/web/public/icons/`; copy `web/favicon.ico` into `apps/web/public/`; update `apps/web/public/manifest.webmanifest` if needed. No app code or assets were changed here.

## Usage rules

- **Tile:** flat gold `#F4CA5E`; no gradient, glow, shadow or extra ring. Radius is 22.6% of tile.
- **Mark:** forest `#0B1A12` on gold; gold on forest; black/white/forest in one colour. Do not recolour or add effects.
- **Seed dot:** replaces the `i` tittle; gold-deep `#7A5309` on light, gold on dark. Never remove it.
- **Projection line:** appears from 32 px. Below 24 px use the simplified R (no projection line, no nodes) — that is the favicon cut.
- **Clear space:** ½ tile height on all sides (40 px at an 80 px tile).
- **Minimum sizes:** symbol 16 px; horizontal lockup 160 px wide; stacked 200 px wide.
- **Wordmark:** Figtree Bold, title case, outlined; do not retype, outline, stretch or replace with another family. Playfair and Nunito are exploration directions only.
- **Backgrounds:** full colour on ivory/cream; reversed (white or gold on forest); one colour on any single-colour surface.

## Fonts & licensing

- Figtree (SIL Open Font License) — final wordmark, outlined.
- Playfair Display (OFL) and Nunito Sans (OFL) — alternate wordmark routes only.
- Assets in this kit are original vector drawings; no library logo was traced. No trademark clearance has been run.
