# Sistem Reka Bentuk UI & PWA

> **Tujuan Pembangunan:** Panduan pembangunan *frontend* (`apps/web`) merangkumi token warna gaya Binance, tipografi kewangan, dan kitar hayat Service Worker PWA.

## 1. Sistem Token Warna (Gaya Binance)

Reka bentuk berteraskan *dark-first fintech* dengan permukaan rata (*flat surfaces*), garisan halus (*hairline borders*), kontras angka tinggi, dan sokongan *toggle Light Mode*.

| Peranan Token CSS | Dark Mode (Lalai) | Light Mode | Kegunaan Utama |
| --- | --- | --- | --- |
| `--bg-canvas` | `#0B0E11` | `#FAFAFA` | Latar belakang utama aplikasi |
| `--bg-surface` | `#1E2329` | `#FFFFFF` | Kad lejar, bekas graf, panel ringkasan |
| `--bg-elevated` | `#2B3139` | `#F5F5F5` | Modal, *dropdown*, bar navigasi aktif |
| `--border-hairline` | `#2B3139` | `#EAECEF` | Garisan pemisah jadual dan kad |
| `--accent-primary` | `#FCD535` | `#FCD535` | Latar butang tindakan utama (*Primary CTA*), isian graf |
| `--accent-text` | `#FCD535` | `#7A6100` | Teks/ikon beraksen, garis graf, tab aktif (kontras AA) |
| `--accent-hover` | `#F0B90B` | `#F0B90B` | Keadaan *hover* / aktif bagi butang utama |
| `--text-primary` | `#EAECEF` | `#181A20` | Tajuk, jumlah baki, angka utama |
| `--text-secondary` | `#848E9C` | `#5F6877` | Label metadata, tarikh, teks bantuan |
| `--semantic-positive` | `#0ECB81` | `#067647` | Caruman masuk, anggaran dividen, pertumbuhan |
| `--semantic-negative` | `#F6465D` | `#B42318` | Pengeluaran, transaksi `Bayaran Zakat`, amaran |

### Garis Panduan Komponen & Tipografi

- **Angka Sejajar:** Wajib guna `font-variant-numeric: tabular-nums;` pada semua amaun RM, peratusan, dan jadual BMB.
- **Kontras CTA:** Teks di atas butang `--accent-primary` (`#FCD535`) wajib menggunakan warna `#181A20`.
- **Navigasi Mudah Alih (*Bottom Nav*):** **Ringkasan**, **Lejar**, **+ Resit** (butang terapung `#FCD535`), **Unjuran**, dan **Zakat / Tetapan**, dengan ikon Tabler dan sokongan *safe area*.
- **Platform Mudah Alih:** input 16px (elak zum iOS), `100dvh`, `overscroll-behavior`, `touch-action: manipulation`, kesan tekan `:active`, hover hanya pada `(hover: hover) and (pointer: fine)`, dan modal menjadi *bottom sheet* di telefon.

## 2. Spesifikasi PWA & Polisi Kemas Kini (Tiada *Silent Reload*)

### Manifes (`apps/web/public/manifest.webmanifest`)

- `name`: `"Rimbun"`
- `short_name`: `"Rimbun"`
- `display`: `"standalone"`
- `background_color`: `"#0B0E11"`
- `theme_color`: `"#1E2329"` (sepadan dengan latar header)
- Ikon: `192x192`, `512x512`, dan `maskable`.

### Kitar Hayat Service Worker (`apps/web/src/sw.ts`)

- **Dilarang *Silent Reload*:** Service Worker **tidak boleh** memanggil `self.skipWaiting()` secara automatik dalam acara `install` dan klien **tidak boleh** memanggil `window.location.reload()` secara senyap.
- **Aliran Disahkan Pengguna:**
  1. Apabila Service Worker baharu berada dalam status `waiting`, SPA memaparkan sepanduk tidak mengganggu: *"Versi baharu Rimbun tersedia. Kemas kini sekarang?"*
  2. Hanya apabila pengguna menekan **Kemas Kini Sekarang**, klien menghantar mesej `SKIP_WAITING` kepada Service Worker dan memuat semula halaman sebaik acara `controllerchange` berlaku. Ini mengelakkan kehilangan input borang atau muat naik resit yang sedang berjalan.
