# 🌳 Rimbun — PWA Pelaburan Dana Harga Tetap (Self-Hosted Cloudflare)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/aufnasa/rimbun)

> **Tujuan Pembangunan:** Rujukan utama repositori untuk pembangun dan operator *self-host* — pengenalan sistem, pemasangan dan deploy, konfigurasi Cloudflare, peraturan kewangan, keselamatan serta struktur monorepo.

> **Penafian Tanda Dagangan:** Rimbun ialah alat pengurusan kewangan peribadi bebas (*open/self-hosted*) dan **tidak berafiliasi, disokong, atau mempunyai kaitan rasmi** dengan Amanah Saham Nasional Berhad (ASNB) atau Permodalan Nasional Berhad (PNB). Nama dana yang dipaparkan di dalam aplikasi hanya digunakan sebagai *preset* data rujukan untuk kemudahan pengguna.
>
> **Bukan nasihat kewangan.** Semua pengiraan dividen, zakat dan unjuran ialah anggaran untuk perancangan peribadi. Ia bukan penyata rasmi, tawaran, atau nasihat pelaburan/cukai. Rujuk penyata rasmi dan penasihat bertauliah sebelum membuat keputusan.

**Rimbun** ialah Aplikasi Web Progresif (PWA) peribadi berciri *self-hosted* yang dibina di atas **satu Cloudflare Worker** (API + SPA) untuk kekal dalam **Cloudflare Free Tier (RM0/bulan)**. Ia membantu pengguna menjejaki caruman bulanan, menganggar dividen berdasarkan **Purata Baki Minimum Bulanan (BMB)**, mengurus anggaran zakat Kelas A, mengurus sub-profil anak, dan menyimulasikan unjuran pertumbuhan jangka panjang (**1 hingga 100 tahun**).

![Pratonton antara muka Rimbun — enam skrin utama reka bentuk baharu](docs/assets/overview-redesign.png)

*Enam skrin utama reka bentuk baharu dengan data demo sintetik: Ringkasan, Lejar, Butiran Lejar, Unjuran, Zakat dan Keluarga — mod cerah, Bahasa Melayu.*

![Menu avatar dan bottom sheet Tukar profil](docs/assets/avatar-menu-profile-sheet.png)

*Menu avatar dengan penukar profil; pilihan dipaparkan dalam bottom sheet dan digunakan pada Ringkasan, Lejar, Unjuran serta Zakat.*

### Gambar App Store

![Enam skrin App Store Rimbun dalam Bahasa Melayu](docs/app-store/preview.png)

*Set 6 panel App Store dalam Bahasa Melayu, direka dalam FigCraft pada 1320 × 2868. Eksport 6.9" dan 6.3" (PNG tanpa alpha) serta papan cerita ada di [`docs/app-store/`](docs/app-store/README.md).*

### Reka bentuk halaman pendaratan

![Halaman pendaratan Rimbun — hero dua bahasa](docs/landing-page/preview-desktop-hero.png)

*Halaman pendaratan dua bahasa (BM/EN) untuk desktop 1440 dan mobile 390, direka dalam FigCraft. Spesifikasi, copy, peta CTA dan handoff ada di [`docs/landing-page/README.md`](docs/landing-page/README.md). Status: reka bentuk sahaja — belum dilaksanakan dalam aplikasi.*

## Ciri Utama

- **BMB 12 bulan mengikut tahun kewangan dana** — setiap dana menggunakan tetingkap FY sendiri; caruman pada 1hb menaikkan BMB bulan semasa, caruman selepas 1hb bermula bulan berikutnya, pengeluaran menurunkan BMB bulan semasa, dan baki akhir tahun di bawah RM1.00 menghasilkan dividen RM0.00.
- **Enam dana harga tetap** — ASB, ASB2, ASB3 Didik, ASM, ASM2 Wawasan dan ASM3, dengan kelas zakat A (kasar) atau B (bersih); kadar dividen dan sasaran caruman bulanan boleh disunting pada setiap lejar.
- **Pengkreditan dividen manual** — Rimbun tidak menyiarkan dividen secara automatik; pengguna merekod `DIVIDEND_REINVEST` pada tarikh kredit supaya BMB tahun kewangan berikutnya dikira dengan betul.
- **Sijil ASBF** — rekod nilai sijil, tarikh mula dan kelas zakat; anggaran dividen ASBF dikira berdasarkan bulan aktif dalam tahun kewangan.
- **Zakat tahunan Kelas A** — gabungan pegangan tunai Kelas A dan ASBF mengikut profil aktif; nisab, kadar, kaedah (`HARTA` / `MUSTAGHALLAT`) dan haul 354 hari diambil kira; pegangan Kelas B dikecualikan. Zakat Kelas A tidak ditolak secara automatik daripada baki atau unjuran.
- **Unjuran 1–100 tahun** — simulasi di pihak klien dengan baki permulaan, caruman bulanan, peraturan caruman 1hb, kadar dividen, Kelas A/B dan pilihan labur semula dividen; output carta, jadual tahun-demi-tahun dan eksport CSV.
- **Resit AI** — muat naik atau tangkap imej/PDF resit; fail dipadatkan dan disimpan dalam R2, Workers AI mengembalikan draf pre-fill untuk disemak, dan borang manual digunakan jika AI tidak tersedia.
- **Profil & perkongsian** — profil sendiri, sub-profil anak, **akaun utama keluarga** (emel + kata laluan ditetapkan pada log masuk pertama), kongsi `VIEW_ONLY` melalui emel dan batal kongsi; API menguatkuasakan akses baca sahaja. **Penukar profil** berada dalam menu avatar (Profil aktif → Tukar profil → bottom sheet); profil yang dipilih menentukan data pada **Ringkasan, Lejar, Unjuran dan Zakat**, dan "Semua profil" menggabungkan semua profil yang boleh diakses (milik + dikongsi).
- **Kawalan akses & audit** — akaun ADMIN pertama dicipta melalui halaman persediaan awal; selepas itu ADMIN menambah akaun utama keluarga melalui **Keluarga** dan pengguna menetapkan kata laluan pada log masuk pertama. Pautan jemputan 24 jam masih disokong oleh API untuk keserasian. Tindakan penting direkodkan dalam log audit.
- **PWA & tema** — manifest dan service worker dengan cache shell serta sepanduk kemas kini (tiada *silent reload*), tema gelap/cerah, **Bahasa Melayu / English** dan nombor tabular.
- **Antara muka baharu (FigCraft 2026)** — 20 keadaan skrin mudah alih baharu dengan navigasi bawah, menu avatar dan bottom sheet profil, helaian bawah lain, token warna Figtree, mod cerah/gelap dan susun atur lajur berpusat yang responsif untuk telefon dan tablet. Kod berada di `apps/web/src/v2/`.
- **Ikon & favicon** — `favicon.ico`/SVG/PNG, `apple-touch-icon` dan ikon PWA 192/512/maskable dijana daripada satu mark tunas emas yang selaras dengan header; semuanya dijana semula dengan `pnpm icons`.

## Enjin Kewangan

### Dana harga tetap (pratetap FY2026)

| Kod | Nama rujukan | Tamat tahun kewangan | Kadar pratetap (Kelas A) |
| --- | --- | --- | --- |
| `ASB` | Amanah Saham Bumiputera | 31 Disember | 6.00% |
| `ASB2` | Amanah Saham Bumiputera 2 | 31 Mac | 5.50% |
| `ASB3_DIDIK` | Amanah Saham Bumiputera 3 Didik | 30 Jun | 5.50% |
| `ASM` | Amanah Saham Malaysia | 31 Mac | 5.00% |
| `ASM2_WAWASAN` | Amanah Saham Malaysia 2 - Wawasan | 31 Ogos | 5.00% |
| `ASM3` | Amanah Saham Malaysia 3 | 30 September | 5.00% |

*Nilai kadar ialah peratus agihan tahunan (RM1.00 seunit, jadi 6.00% bersamaan 6.00 sen seunit). Kadar di atas ialah pratetap FY2026 yang boleh ditukar pada setiap lejar. Hanya satu lejar bagi setiap kod dana dibenarkan bagi setiap profil. Kadar dividen bersih Kelas B = kadar × 0.9743 (potongan zakat 2.57%).*

### Peraturan BMB dan dividen

- **BMB bulanan** ialah baki terendah dalam bulan tersebut, bukan purata baki harian.
- **Caruman:** caruman pada 1hb menaikkan BMB bulan semasa; caruman pada 2hb hingga hujung bulan hanya bermula bulan berikutnya.
- **Pengeluaran:** sebarang pengeluaran (`WITHDRAWAL` / `ZAKAT_PAYMENT`) mengurangkan BMB bulan semasa jika baki baharu lebih rendah daripada baki minimum sebelumnya.
- **Minimum RM1.00:** jika baki pada hari terakhir tahun kewangan kurang daripada RM1.00, dividen FY tersebut ialah RM0.00.
- **Dividen manual:** rekod dividen yang dikreditkan sebagai `DIVIDEND_REINVEST` (atau `DEPOSIT`) pada tarikh kredit. Tiada pengkreditan automatik.

```text
Dividen kasar  = (jumlah BMB 12 bulan ÷ 12) × kadar%
Dividen Kelas B = dividen kasar × 0.9743
```

Anggaran tahun kewangan semasa menggunakan BMB sebenar untuk bulan yang telah berlalu dan dua mod untuk bulan hadapan: **Konservatif** (baki semasa kekal) atau **Konsisten** (menambah sasaran caruman bulanan).

### Sijil ASBF

Dividen ASBF dikira daripada nilai sijil mengikut bilangan bulan aktif dalam tahun kewangan dana. Rimbun menggunakan model ringkas ini untuk anggaran; ia tidak memodelkan jadual amortisasi, tunggakan atau kos pembiayaan.

### Zakat Kelas A

- Hanya pegangan **Kelas A** dikira; pegangan ASBF/ASB Kelas B dikecualikan secara automatik.
- **Akaun tunai:** kaedah `HARTA` menggunakan asas modal + dividen; kaedah `MUSTAGHALLAT` menggunakan dividen tahunan. Kelayakan `HARTA` memerlukan cukup haul (354 hari daripada transaksi pertama) dan jumlah mencapai nisab.
- **Sijil ASBF:** zakat dikira atas hasil/dividen; 12 bulan aktif dianggap cukup haul. Tunggakan (`arrearsRm`) belum didedahkan melalui UI.
- **Tetapan lalai:** nisab RM38,748, kadar 2.5%, kaedah `HARTA`; semuanya boleh diubah dalam UI dan disimpan dalam D1.
- Zakat Kelas A tidak ditolak automatik. Jika bayaran zakat dibuat daripada lejar, rekod `ZAKAT_PAYMENT` supaya baki dan BMB sebenar dikemas kini.

### Unjuran

- Julat 1–100 tahun dengan pintasan tempoh, carta simpanan berlapis, jadual tahun-demi-tahun dan eksport CSV.
- Parameter: baki permulaan, caruman bulanan, peraturan 1hb, kadar dividen, Kelas A/B, dan sama ada 100% dividen dilabur semula atau dikeluarkan.
- Skop unjuran mengikut profil aktif: semua profil yang boleh diakses (milik + dikongsi) atau satu profil; **unjuran per-lejar belum dilaksanakan**.
- Zakat Kelas A tidak ditolak secara automatik dalam unjuran. Kelas B menggunakan kadar dividen bersih.

Butiran penuh, contoh pengiraan dan kes tepi: [`docs/02-FINANCE-ENGINE.md`](docs/02-FINANCE-ENGINE.md).

## Tindanan Teknologi

- **Runtime & hosting:** Cloudflare Workers — satu Worker untuk API Hono dan aset statik SPA; disasarkan untuk Cloudflare Free Tier.
- **Backend:** Hono 4, TypeScript, Zod.
- **Frontend:** React 19, Vite 6, Tailwind CSS 4, Tabler Icons, TypeScript; PWA dengan manifest dan service worker.
- **Pangkalan data:** Cloudflare D1 (SQLite; 11 jadual dalam 3 migrasi), dengan `@rimbun/finance-core` sebagai enjin tulen yang dikongsi API dan SPA.
- **Storan fail:** Cloudflare R2 untuk resit.
- **KV & cache:** Cloudflare KV untuk rate-limit log masuk, rahsia sesi dan cache semakan versi.
- **AI:** Cloudflare Workers AI untuk ekstraksi resit (`@cf/meta/llama-3.2-11b-vision-instruct`), dengan fallback manual.
- **Alat:** Node.js 22+, pnpm 10.31+ (workspace), Wrangler 4, Vitest.

## Seni Bina

```mermaid
flowchart LR
  B["PWA (React 19)<br/>apps/web"] -->|"HTTP /api/*"| W["Cloudflare Worker<br/>Hono + ASSETS"]
  W -->|"aset statik + SPA fallback"| B
  W --> H["Hono API"]
  H --> D[("D1<br/>data kewangan")]
  H --> K[("KV<br/>rate limit, sesi, cache")]
  H --> R[("R2<br/>fail resit")]
  H --> AI["Workers AI<br/>OCR resit"]
  H --> G["GitHub API<br/>semakan versi"]
```

- **Satu Worker, dua peranan:** `wrangler.jsonc` menunjuk ke `apps/worker/src/index.ts`; aset SPA dari `apps/web/dist` dihidangkan melalui binding `ASSETS` dengan fallback `index.html` untuk laluan SPA.
- **Enjin dikongsi:** BMB, katalog dana, zakat dan unjuran berada dalam `packages/finance-core`, digunakan oleh Worker dan SPA supaya formula tidak berbeza antara pelayan dan klien.
- **Data:** D1 menyimpan pengguna, profil, perkongsian, katalog dana, lejar, transaksi, resit, sijil ASBF, tetapan, log audit dan jemputan. R2 menyimpan fail resit; KV menyimpan rate-limit log masuk, rahsia sesi jika tidak ditetapkan melalui env dan cache versi 6 jam.
- **Autentikasi & kebenaran:** sesi cookie HttpOnly bertandatangan HMAC; semua laluan API dilindungi kecuali yang awam; akses profil dan `VIEW_ONLY` disemak di pelayan.
- **PWA:** service worker menyimpan cache shell dan tidak melakukan reload senyap; kemas kini menunggu tindakan pengguna melalui sepanduk.

Butiran: [`docs/03-ARCHITECTURE-AND-DB.md`](docs/03-ARCHITECTURE-AND-DB.md) dan [`docs/08-SYSTEM-ANALYSIS.md`](docs/08-SYSTEM-ANALYSIS.md).

## Mula Pantas

### Keperluan

- Node.js **22+** dan pnpm **10.31+** (cth. `corepack enable`).
- Git.
- Akaun Cloudflare hanya diperlukan untuk deploy; pembangunan tempatan menggunakan state tempatan Wrangler.

### Langkah

```bash
pnpm install
pnpm build
pnpm db:migrate:local
pnpm dev:worker
```

1. Buka `http://localhost:8787`.
2. Jika pangkalan data kosong, halaman **Persediaan Awal Rimbun** dipaparkan. Cipta akaun ADMIN pertama.
3. Selepas akaun pertama wujud, pendaftaran awam dikunci. Pengguna lain ditambah oleh ADMIN (kata laluan sementara atau pautan jemputan 24 jam).

`pnpm build` membina `finance-core` dan SPA ke `apps/web/dist`; `pnpm dev:worker` (`wrangler dev`) menghidangkan SPA yang telah dibina bersama API. Untuk *hot reload* frontend, biarkan Worker berjalan dan jalankan Vite dalam terminal berasingan:

```bash
pnpm dev:web   # http://localhost:5173, proxy /api ke 8787
```

- State tempatan disimpan di `.wrangler/state` dan diabaikan oleh Git.
- **Workers AI tidak disokong dalam `wrangler dev` tempatan.** Muat naik resit akan menyimpan fail ke R2 dan membuka borang manual; OCR sebenar berjalan selepas deploy ke Cloudflare.
- Tiada akaun atau kata laluan lalai. Akaun pertama dicipta oleh anda melalui halaman persediaan.

## Deploy ke Cloudflare

Butang di bahagian atas menggunakan [Deploy to Cloudflare button](https://developers.cloudflare.com/workers/platform/deploy-buttons/).

### Pilihan A — Butang Deploy to Cloudflare

1. Klik butang **Deploy to Cloudflare** di atas.
2. Cloudflare akan menyalin repositori ke akaun GitHub anda, membaca `wrangler.jsonc`, dan menyediakan Workers Builds.
3. Resource **D1, KV, R2 dan Workers AI** diprovisionkan secara automatik; ID resource ditulis semula ke dalam `wrangler.jsonc` dalam repo salinan anda.
4. Buka URL Worker yang diberikan, kemudian cipta akaun ADMIN pertama.

**Keperluan penting:** Deploy to Cloudflare button hanya berfungsi untuk repositori **awam** (public). Jika anda menggunakan fork, tukar URL `aufnasa/rimbun` dalam badge di atas kepada URL fork anda. Repositori ini mengandungi satu Worker di akar (bukan beberapa Worker dalam subdirektori), jadi URL akar sesuai digunakan.

Cloudflare mengesan skrip `build` dan `deploy` dalam `package.json`; jika borang Workers Builds meminta anda menetapkan atau menyemak command, gunakan:

| Tetapan | Nilai |
| --- | --- |
| Root directory | `/` |
| Build command | `pnpm install --frozen-lockfile && pnpm run build` |
| Deploy command | `pnpm run deploy:ci` |

`pnpm run deploy` / `deploy:ci` menjalankan `scripts/deploy.mjs`: migrasi D1 `--remote` dahulu, kemudian `wrangler deploy`. Jika ini ialah pemasangan baharu dan D1 belum wujud, skrip akan deploy dahulu untuk mencetuskan provisioning, kemudian menjalankan migrasi. `deploy:ci` menjalankan aliran yang sama untuk Workers Builds.

### Pilihan B — Deploy manual

```bash
pnpm install
pnpm exec wrangler login
pnpm build
pnpm run deploy
```

Dengan Wrangler 4.45+, binding KV, R2 dan D1 yang belum wujud akan diprovisionkan secara automatik semasa deploy. Semak akaun Cloudflare anda untuk memastikan had dan kuota Free Tier mencukupi. Butiran langkah demi langkah dan prosedur naik taraf ada dalam [`docs/06-SELFHOST-RUNBOOK.md`](docs/06-SELFHOST-RUNBOOK.md).

### Selepas deploy

- Semak `GET /api/health` — respons: `{"ok":true,"service":"rimbun-worker"}`.
- Tetapkan `GITHUB_REPO` dalam `wrangler.jsonc` kepada `<pemilik>/<repo>` anda (contoh `aufnasa/rimbun`) supaya `GET /api/system/version` dapat menyemak release GitHub. Nilai lalai repo ini ialah `owner/rimbun` (placeholder).
- Tetapkan `APP_VERSION` mengikut versi rilis anda; nilai semasa **0.1.0**.
- Pilihan: tetapkan `SESSION_SECRET` melalui `pnpm exec wrangler secret put SESSION_SECRET` (minimum 16 aksara). Jika tidak ditetapkan, rahsia rawak dijana dan disimpan dalam KV.
- Pilihan: tambah custom domain dalam Cloudflare Dashboard.
- Selepas mengubah tetapan Worker, deploy semula (`pnpm run deploy` atau push ke branch Workers Builds).

### Sandaran & kemas kini

```bash
pnpm run db:backup   # eksport D1 remote ke ./backups/
pnpm run deploy      # migrasi + deploy versi baharu
```

Skrip sandaran menganggap nama pangkalan data lalai `rimbun-db`. Untuk peningkatan versi, sandarkan D1 dahulu dan ikuti runbook. Jika Workers Builds digunakan, push ke branch produksi akan mencetuskan build dan deploy.

### Repo deployment berasingan (mirror)

Jika Cloudflare Workers Builds menggunakan repo berasingan — contohnya repo persendirian yang diimport oleh *Deploy to Cloudflare* — workflow [`.github/workflows/sync-from-upstream.yml`](.github/workflows/sync-from-upstream.yml) menyelaraskan repo deployment dengan canonical `aufnasa/rimbun` setiap 30 minit atau melalui **Actions → Sync deployment repo → Run workflow**.

Workflow ini opt-in: tetapkan `RIMBUN_SYNC_ENABLED=true` di repo deployment (`RIMBUN_UPSTREAM_REPO` pilihan, lalai `aufnasa/rimbun`). Ia mengklon upstream awam dan mengekalkan `wrangler.jsonc` repo deployment (ID D1/KV/R2 serta vars seperti `GITHUB_REPO`), jadi resource Cloudflare tidak ditimpa; sebarang perubahan upstream pada `wrangler.jsonc` perlu digabungkan secara manual. Tiada secret diperlukan untuk kod, docs dan perubahan config lain. Jika upstream mengubah fail `.github/workflows/`, sediakan secret `RIMBUN_SYNC_TOKEN` (fine-grained PAT dengan Contents + Workflows read/write pada repo deployment) atau selaraskan fail workflow secara manual. Arahan penuh dan contoh command ada dalam [docs/06-SELFHOST-RUNBOOK.md](docs/06-SELFHOST-RUNBOOK.md).

## Konfigurasi

Konfigurasi Worker berada dalam [`wrangler.jsonc`](wrangler.jsonc).

| Tetapan | Lalai | Kegunaan |
| --- | --- | --- |
| `APP_VERSION` | `0.1.0` | Versi semasa yang dipaparkan dan dibandingkan dengan release GitHub. |
| `GITHUB_REPO` | `owner/rimbun` | `<pemilik>/<repo>` untuk semakan release; **tukar kepada repo anda**. |
| `SESSION_SECRET` | *(tidak ditetapkan)* | Rahsia tandatangan sesi pilihan (≥16 aksara); jika kosong, dijana dan disimpan dalam KV. |
| D1 `DB` | `rimbun-db` | Data aplikasi; migrasi dalam `apps/worker/migrations/`. |
| KV `KV` | — | Rate-limit log masuk, rahsia sesi, cache versi. |
| R2 `RECEIPTS_BUCKET` | `rimbun-receipts` | Fail resit yang dimuat naik. |
| Workers AI `AI` | — | OCR resit. |

- Jangan tukar nama binding (`DB`, `KV`, `RECEIPTS_BUCKET`, `AI`) tanpa mengemas kini kod.
- Jangan simpan rahsia dalam `wrangler.jsonc` atau commit fail `.dev.vars`/`.env`; gunakan `wrangler secret put` atau dashboard.
- Tetapan berikut disimpan dalam D1 dan boleh diubah melalui UI: nisab, kadar dan kaedah zakat; kadar dividen setiap lejar; sasaran caruman bulanan; tema.
- `pnpm run db:backup` dan runbook menggunakan nama DB `rimbun-db`; jika anda menamakan DB lain semasa setup, selaraskan skrip tersebut.

## Keselamatan & Privasi

- **Tiada akaun lalai:** akaun ADMIN pertama dicipta melalui `/setup` apabila pengguna belum wujud; selepas itu pendaftaran awam dikunci.
- **Pengurusan pengguna:** ADMIN boleh mencipta pengguna dengan kata laluan sementara atau pautan jemputan 24 jam, menetapkan semula kata laluan, menyahtaktifkan akaun dan menukar peranan. Pengguna sementara dipaksa menukar kata laluan sebelum boleh menggunakan API lain.
- **Kata laluan & sesi:** PBKDF2-SHA256 (100,000 iterasi); cookie sesi `rimbun_session` bertandatangan HMAC, `HttpOnly`, `SameSite=Lax`, `Secure` di HTTPS dan sah selama 7 hari.
- **Pembatalan sesi:** perubahan kata laluan atau reset oleh ADMIN menaikkan `session_epoch`, jadi token lama terbatal serta-merta.
- **Rate limit:** log masuk dihadkan kepada 10 percubaan dalam 15 minit bagi setiap pasangan IP + emel dalam KV.
- **Kebenaran pelayan:** setiap lejar, transaksi, sijil, perkongsian dan resit disemak terhadap pemilik profil atau akses `VIEW_ONLY`; permintaan tulis rentas asal ditolak. Permintaan tulis juga dilindungi oleh semakan Origin.
- **Header keselamatan:** CSP, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy` dan `Permissions-Policy`.
- **Audit:** tindakan penting seperti cipta/padam lejar, muat naik/padam resit, perkongsian, pemindahan profil, pengurusan pengguna dan perubahan kata laluan ditulis ke log audit.
- **Privasi:** data kewangan disimpan dalam akaun Cloudflare anda (D1) dan fail resit dalam R2. Tiada analytics atau telemetri pihak ketiga. Imej resit diproses oleh Workers AI; semakan versi membuat panggilan ke API GitHub. Tiada data dihantar ke pelayan Rimbun yang berasingan.
- **Operator:** anda bertanggungjawab atas keselamatan akaun Cloudflare, sandaran D1, akses domain dan pilihan `SESSION_SECRET`. Penemuan audit serta sisa kerja keselamatan didokumenkan dalam [`docs/08-SYSTEM-ANALYSIS.md`](docs/08-SYSTEM-ANALYSIS.md).

## Struktur Monorepo

```text
rimbun/
├── .github/
│   └── workflows/               # sync-from-upstream.yml (mirror deployment)
├── apps/
│   ├── worker/                  # Hono API + migrasi D1
│   │   ├── migrations/          # 0001_init, 0002_invites, 0003_session_epoch
│   │   └── src/                 # index.ts, types.ts, lib/, routes/
│   └── web/                     # React 19 + Vite 6 + Tailwind 4 PWA
│       ├── public/              # manifest.webmanifest, favicon & ikon PWA
│       └── src/                 # App.tsx, pages/, components/, lib/, theme/, sw.ts
├── packages/
│   └── finance-core/            # Enjin tulen TypeScript (dikongsi API & SPA)
│       ├── src/                 # bmb.ts, funds.ts, zakat.ts, projection.ts
│       └── test/                # Ujian Vitest
├── scripts/                     # deploy.mjs, backup-d1.mjs, generate-icons.mjs
├── docs/                        # Dokumentasi modular 01–08
├── wrangler.jsonc               # Worker, aset, D1, KV, R2, AI
├── package.json
└── README.md
```

## Skrip

| Command | Fungsi |
| --- | --- |
| `pnpm dev:worker` | Jalankan Worker tempatan di `http://localhost:8787` (SPA terbina + API). |
| `pnpm dev:web` | Jalankan Vite dev server di `http://localhost:5173` dengan proxy `/api` ke 8787. |
| `pnpm build` | Bina `finance-core` dan SPA ke `apps/web/dist`. |
| `pnpm icons` | Jana favicon, ikon PWA dan SVG logo ke `apps/web/public/`. |
| `pnpm typecheck` | Semak TypeScript bagi semua workspace. |
| `pnpm test` | Jalankan semua ujian Vitest. |
| `pnpm db:migrate:local` | Apply migrasi D1 pada state tempatan. |
| `pnpm db:migrate:remote` | Apply migrasi D1 pada pangkalan data remote. |
| `pnpm db:backup` | Eksport D1 remote ke `./backups/`. |
| `pnpm deploy` | Migrasi + deploy Worker (dengan fallback fresh-install). |
| `pnpm deploy:ci` | Aliran deploy yang sama untuk Workers Builds/CI. |

`pnpm dev:worker` memerlukan `pnpm build` terdahulu untuk aset SPA. Untuk pembangunan frontend aktif, gunakan `pnpm dev:web` bersama Worker.

## Pengujian

```bash
pnpm typecheck
pnpm test
pnpm build
```

Setakat 23 Disember 2026: **22 ujian lulus** (14 enjin kewangan + 8 integrasi Worker API), `typecheck` dan `build` lulus. Ujian meliputi peraturan BMB, zakat Kelas A/B, unjuran, bootstrap ADMIN, RBAC/`VIEW_ONLY`, resit AI dan fallback, haul, header keselamatan, serta pemadaman resit. Senarai lengkap dan bukti: [`docs/08-SYSTEM-ANALYSIS.md`](docs/08-SYSTEM-ANALYSIS.md).

## Had & Status

- Rimbun ialah MVP yang berfungsi untuk **dana harga tetap** (RM1.00 seunit) dan bukan platform pelaburan serba lengkap. Kadar dividen ialah pratetap FY2026 yang boleh disunting, bukan data pasaran secara langsung.
- Anggaran dividen/zakat/unjuran adalah untuk perancangan; pengkreditan dividen adalah manual.
- Model ASBF adalah ringkas: tiada amortisasi, tunggakan atau kos pembiayaan; unjuran per-lejar belum ada; zakat Kelas A tidak ditolak automatik dalam unjuran.
- OCR resit bergantung kepada Workers AI dan boleh gagal; borang manual dan fallback disediakan. `DELETE /api/receipts/:id` tersedia di API tetapi belum ada butang padam dalam UI.
- Tiada aliran reset kata laluan melalui emel; ADMIN perlu menetapkan semula kata laluan.
- Had keselamatan yang diketahui dan sisa kerja: lihat lajur **Remaining** dalam jadual log penyelesaian [`docs/08-SYSTEM-ANALYSIS.md`](docs/08-SYSTEM-ANALYSIS.md).
- Galeri penuh 22 tangkapan skrin dan seed demo berada dalam `ui-preview/`; folder tersebut ialah pratonton tempatan dan tidak dijejak oleh Git.

## Sumbangan

Isu dan *pull request* dialu-alukan. Sebelum menghantar perubahan, jalankan `pnpm typecheck && pnpm test && pnpm build`. Jangan sertakan data kewangan sebenar, fail `.dev.vars`/`.env`, atau kunci Cloudflare dalam commit.

## Dokumentasi

Dokumentasi modular kini terdiri daripada 9 fail Markdown (termasuk README ini):

| Fail | Laluan | Tajuk | Tujuan Pembangunan |
| --- | --- | --- | --- |
| Fail 1 | `README.md` | [Rimbun — PWA Pelaburan Dana Harga Tetap (Self-Hosted Cloudflare)](README.md) | Gambaran keseluruhan, pemasangan/deploy, ciri, keselamatan & struktur monorepo |
| Fail 2 | `docs/01-PRODUCT-SPEC.md` | [Spesifikasi Produk & Kawalan Akses](docs/01-PRODUCT-SPEC.md) | Statement of Intent, skop & kawalan akses (RBAC) |
| Fail 3 | `docs/02-FINANCE-ENGINE.md` | [Spesifikasi Enjin Kewangan (finance-core)](docs/02-FINANCE-ENGINE.md) | Spesifikasi `packages/finance-core` (BMB, Zakat, Unjuran) |
| Fail 4 | `docs/03-ARCHITECTURE-AND-DB.md` | [Seni Bina Cloudflare & Skema D1](docs/03-ARCHITECTURE-AND-DB.md) | Seni bina Single Worker, `wrangler.jsonc` & skema D1 |
| Fail 5 | `docs/04-API-AND-AI-RECEIPTS.md` | [Kontrak API & Aliran Resit AI](docs/04-API-AND-AI-RECEIPTS.md) | Kontrak REST API & aliran OCR Resit (R2 + Workers AI) |
| Fail 6 | `docs/05-UI-DESIGN-AND-PWA.md` | [Sistem Reka Bentuk UI & PWA](docs/05-UI-DESIGN-AND-PWA.md) | Reka bentuk FigCraft 2026 (Dark/Light, BM/EN) & polisi PWA |
| Fail 7 | `docs/06-SELFHOST-RUNBOOK.md` | [Runbook Operasi & Self-Host](docs/06-SELFHOST-RUNBOOK.md) | Panduan pemasangan, CI Cloudflare, migrasi & naik taraf |
| Fail 8 | `docs/07-ROADMAP-AND-QA.md` | [Pelan MVP & Senarai Semak QA](docs/07-ROADMAP-AND-QA.md) | Fasa MVP, senarai semak ujian kritikal & rujukan |
| Fail 9 | `docs/08-SYSTEM-ANALYSIS.md` | [Analisis Sistem Dilaksanakan](docs/08-SYSTEM-ANALYSIS.md) | Analisis pelaksanaan, bukti ujian, penemuan & status penyelesaian |

## Lesen

Projek ini dilesenkan di bawah [MIT License](LICENSE).
