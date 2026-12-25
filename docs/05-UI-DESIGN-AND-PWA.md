# Sistem Reka Bentuk UI & PWA

> **Tujuan Pembangunan:** Panduan *frontend* (`apps/web`) untuk reka bentuk FigCraft 2026 yang baharu — token warna, tipografi, susun atur mudah alih/tablet, aliran akaun keluarga, bahasa dan kitar hayat Service Worker PWA.

## 1. Reka Bentuk Semasa — FigCraft 2026

Antara muka baharu berada di **`apps/web/src/v2/`** dan menggantikan gaya Binance lama. `apps/web/src/main.tsx` hanya memuatkan `v2/styles.css` dan `v2/App.tsx`; fail lama dikekalkan sebagai rujukan tetapi tidak lagi dimuatkan. Sumber reka bentuk: `apps/web/src/v2/styles.css` (+ `screens/*.css`).

### Token warna (`styles.css`)

Pengguna baharu bermula dalam mod cerah dan boleh menukar **Mod gelap** dalam **Tetapan**. Tema disimpan dalam D1 dan dibaca semula setiap kali log masuk (pengguna sedia ada mengekalkan pilihan mereka). Token mengikut tema FigCraft:

| Peranan | Cerah | Gelap |
| --- | --- | --- |
| `--bg-canvas` (kanvas aplikasi) | `#FFFFFF` | `#07110C` |
| `--bg-surface` (kad/baris) | `#FFFDF7` | `#101B14` |
| `--bg-raised` (kad terangkat) | `#F1EADD` | `#16251C` |
| `--bg-sheet` (helaian bawah) | `#F8F3E9` | `#0C1812` |
| `--bg-nav` (bar navigasi) | `#FFFDF7` | `#0D1812` |
| `--text-primary` | `#182016` | `#F6F1E6` |
| `--text-muted` | `#556156` | `#9DAA9F` |
| `--gold` / `--gold-text` | `#F4CA5E` / `#7A5309` | `#F4CA5E` / `#F4CA5E` |
| `--gold-soft` (pil/nota) | `#F4CA5E33` | `#F4CA5E1F` |
| `--mint-text` / `--mint-soft` | `#1B6B49` / `#8AD9B033` | `#8AD9B0` / `#8AD9B01A` |
| `--border-default` / `--divider` | `#16190F14` / `#16190F0D` | `#FFFFFF14` / `#FFFFFF33` |
| `--ink-on-gold` (teks di atas emas) | `#16190F` | `#16190F` |
| `--chart-bar` (BMB) | `#B58416` | `#F4CA5E` |
| `--receipt-paper` / `--receipt-ink` | `#F4ECDC` / `#16190F` | `#F4ECDC` / `#16190F` |

Komponen lain menggunakan `--bg-board`, `--bg-nav`, `--control-track`, `--control-handle`, `--control-thumb`, `--scrim` dan `--app-max` (`430px`).

### Tipografi & susun atur

- **Figtree Variable** (dibundel melalui `@fontsource-variable/figtree`), berat 500/600/700. Tajuk halaman 20/600 (lh 32), jumlah utama 32/700 (home) atau 36/600 (lejar), label 12/500, medan 16, butang footer 16/600, navigasi 12/500–600.
- **Rujukan 390×844**; shell dihadkan kepada lajur `--app-max` 430px dan berpusat pada tablet dengan latar `--bg-board` + bayang. Chrome peranti FigCraft (status bar 44px dengan 9:41/isyarat/WiFi/bateri dan home indicator 132×5) dirender dalam pelayar; dalam mod `display-mode: standalone` chrome palsu disembunyikan dan `env(safe-area-inset-*)` (dengan `viewport-fit=cover`) mengambil alih. Butang dan helaian menggunakan safe area bawah.
- **Navigasi:** tab **Ringkasan / Lejar / Rekod / Unjuran / Zakat**; butang tengah **Rekod** terapung membuka Tambah Rekod. Top bar memaparkan mark Rimbun + avatar. Menu avatar mengandungi **Profil aktif**, **Keluarga**, **Tetapan** dan **Log keluar**; menekan kad profil membuka **bottom sheet Tukar profil**. Subhalaman menggunakan `ScreenHeader` (butang kembali) dan `ActionBar` melekat di bawah. Stack laluan disegerakkan dengan History API: butang/gestur Back pelayar dan Android mempop skrin dalam aplikasi, Forward berfungsi, dan muat semula halaman memulihkan skrin semasa melalui `history.state`.
- **Helaian bawah (`Sheet`)** untuk Log masuk, Akaun baharu, Tukar profil, pemilih, sijil ASBF, padam dan lain-lain; fokus terperangkap, `Esc`/skrim menutup, fokus dipulihkan, dan **leret ke bawah** pada pemegang atau kepala helaian menutup helaian (leret perlahan di bawah ambang akan melantun semula). Bottom sheet **Tukar profil** (396px dari atas) menyenaraikan Semua profil + setiap profil milik/kongsi, dengan tanda kunci untuk profil kongsi; pilihan dipaparkan sebagai `Profil aktif` pada menu avatar.
- **Skop profil global:** profil aktif disimpan dalam `AppContext` dan `localStorage` per pengguna (`rimbun-profile-scope:<userId>`), lalu digunakan oleh **Ringkasan, Lejar, Unjuran dan Zakat**; "Semua profil" menggabungkan semua profil yang boleh diakses. Zakat dikira semula daripada item profil untuk skop tunggal; Unjuran menggunakan jumlah baki tunai profil aktif; Home/Lejar menggunakan profil aktif yang sama. Profil kongsi ditanda `Dikongsi` dan `VIEW_ONLY`.
- **Platform mudah alih:** input 16px, `100dvh`, `overscroll-behavior: none`, `touch-action: manipulation`, `:active` press feedback, `:hover` hanya pada `(hover: hover) and (pointer: fine)`, `user-select: none` pada kawalan sahaja. **Gestur sentuh:** leret kiri/kanan antara tab utama (Ringkasan ↔ Lejar ↔ Unjuran ↔ Zakat) dengan peralihan slaid mengikut arah, leret dari tepi kiri ke kanan pada subhalaman untuk kembali, dan leret ke bawah untuk menutup helaian bawah. Leret menegak dan zum cubit dikekalkan untuk pelayar; kawasan tatal mendatar dan medan input diabaikan.
- **Aksesibiliti:** label medan bersambung (`htmlFor`/`useId`), `aria-invalid`, peranan dialog/switch/listbox, `aria-current` pada tab, `role="status"` untuk toast.

### Skrin & aliran baharu

- **Ringkasan / Lejar / Butiran Lejar** — jumlah pegangan, dividen, sijil ASBF dan zakat; carta BMB 12 bulan; ASBF sijil (tambah/padam); transaksi boleh disunting (butang hanya untuk pemilik).
- **Rekod** — Tambah/Edit Rekod dengan Imbas Resit (AI pre-fill + fallback manual), jenis transaksi, jumlah, tarikh, rujukan, nota; padam rekod.
- **Unjuran / Zakat / Tetapan Zakat** — enjin unjuran sebenar; senarai pralihat pegangan zakat; tetapan nisab/kadar/kaedah.
- **Keluarga** — profil keluarga + akaun utama (emel) + perkongsian `VIEW_ONLY`; **Tambah/Edit Ahli Keluarga** untuk akaun utama atau sub-profil.
- **Log masuk** — emel dahulu: akaun sedia ada → kata laluan; akaun baharu (dicipta ADMIN melalui Keluarga) → tetapkan kata laluan; pautan jemputan `/invite/:token` masih disokong.
- **Tetapan** — akaun, bahasa (**Bahasa Melayu / English**) dan Mod gelap; versi Rimbun; log keluar. Semua teks melalui `t()` dalam `v2/i18n.tsx` (kamus `EN` lengkap); bulan/tarikh dan sapaan juga mengikut bahasa.
- **Pemetaan kod dana:** paparan menggunakan kod pendek FigCraft (`ASB3_DIDIK` → `ASB3`, `ASM2_WAWASAN` → `ASM2`, sijil ASBF → `ASBF`) melalui `fundCodeText()`; API/DB kekal dengan kod penuh.
- **Tema & bahasa:** tema dan bahasa disimpan dalam D1 (`user_settings.theme` / `user_settings.language`), dimuatkan semula selepas log masuk dan turut dicerminkan ke `localStorage` untuk paparan awal; menukar tema menghantar `PATCH /api/settings`.

## 2. Spesifikasi PWA & Polisi Kemas Kini (Tiada *Silent Reload*)

### Manifes (`apps/web/public/manifest.webmanifest`)

- `name`: `"Rimbun"`, `short_name`: `"Rimbun"`, `display`: `"standalone"`.
- `background_color`: `"#FFFFFF"`; `theme_color`: `"#FFFFFF"` (sepadan dengan permukaan atas; JS menukar `meta[name="theme-color"]` kepada `#07110C` dalam mod gelap).
- Ikon PWA: `192x192` dan `512x512` (`purpose: any`), serta `maskable` 192/512; favicon ICO/SVG/PNG dan `apple-touch-icon.png` (180).

### Logo & Set Ikon

- **Mark:** tunas tiga daun (Tabler Icons `plant-2`, MIT) di atas tile emas bergradien dengan sorotan lembut; digunakan dalam header/top bar dan skrin log masuk.
- **Penjanaan:** semua fail dijana daripada satu sumber SVG melalui `scripts/generate-icons.mjs` — jalankan `pnpm icons`. Jangan edit PNG/ICO secara manual.
- **Kemas kini cache:** naikkan `CACHE_NAME` dalam `apps/web/src/sw.ts` (kini `rimbun-shell-v4`) apabila set aset shell berubah.

### Kitar Hayat Service Worker (`apps/web/src/sw.ts`)

- **Tiada *silent reload*:** `skipWaiting()` tidak dipanggil automatik semasa `install`; klien tidak memuat semula secara senyap.
- **Aliran disahkan pengguna:** apabila worker baharu `waiting`, `v2/SwUpdate.tsx` memaparkan sepanduk *"Versi baharu Rimbun tersedia. Kemas kini sekarang?"*. Hanya selepas pengguna menekan **Kemas kini**, klien menghantar `SKIP_WAITING` dan memuat semula pada `controllerchange`.
- **Pendaftaran:** `SwUpdateBanner` mendaftar `/sw.js` dalam build produksi (tidak didaftarkan dalam `vite dev`).
