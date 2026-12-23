# 🌳 Rimbun — PWA Pelaburan Dana Harga Tetap (*Self-Hosted* Cloudflare)

> **Tujuan Pembangunan:** Rujukan utama repositori untuk pembangun dan operator *self-host* (pengenalan, penafian tanda dagangan, tindanan teknologi, dan struktur folder).

**Rimbun** ialah Aplikasi Web Progresif (PWA) peribadi berciri *self-hosted* yang dibina di atas **satu Cloudflare Worker** (API + SPA) untuk kekal dalam **Cloudflare Free Tier (RM0/bulan)**. Ia membantu pengguna menjejaki caruman bulanan, mengira anggaran dividen tepat berdasarkan **Purata Baki Minimum Bulanan (BMB)**, mengurus anggaran zakat Kelas A, mengurus sub-profil anak, dan mensimulasikan unjuran pertumbuhan jangka panjang (**1 hingga 100 tahun**).

> **Penafian Tanda Dagangan (*Disclaimer*):** Rimbun ialah alat pengurusan kewangan peribadi bebas (*open/self-hosted*) dan **tidak berafiliasi, disokong, atau mempunyai kaitan rasmi** dengan Amanah Saham Nasional Berhad (ASNB) atau Permodalan Nasional Berhad (PNB). Nama dana yang dipaparkan di dalam aplikasi hanya digunakan sebagai *preset* data rujukan untuk kemudahan pengguna.

## Lesen

Projek ini dilesenkan di bawah [MIT License](LICENSE).

## Tindanan Teknologi (*Tech Stack*)

- **Runtime & Hosting:** Cloudflare Workers (Single Worker: API + Static Assets SPA)
- **Backend API:** Hono + TypeScript + Zod
- **Frontend SPA:** React + Vite + TypeScript + Tailwind CSS (PWA)
- **Pangkalan Data:** Cloudflare D1 (SQLite)
- **Storan Fail Resit:** Cloudflare R2
- **Ekstraksi Resit (*Auto-Fill*):** Cloudflare Workers AI
- **Cache & Rate-Limit:** Cloudflare KV

## Struktur Monorepo

```text
rimbun/
├── package.json                 # Skrip workspace-aware (build, migrate, deploy)
├── pnpm-workspace.yaml
├── wrangler.jsonc               # Konfigurasi Worker & Bindings (D1, KV, R2, AI)
├── scripts/
│   ├── deploy.mjs               # Skrip deploy dengan migrasi & fresh-install fallback
│   ├── backup-d1.mjs            # Skrip eksport sandaran D1 sebelum naik taraf
│   └── generate-icons.mjs       # Jana ikon PWA (192/512/maskable)
├── packages/
│   └── finance-core/            # Enjin tulen TypeScript (dikongsi API & SPA)
│       ├── src/bmb.ts           # Formula Purata BMB 12 bulan & Kelas A/B
│       ├── src/zakat.ts         # Kalkulator Zakat Kelas A (3 kaedah)
│       ├── src/projection.ts    # Enjin unjuran 1–100 tahun
│       └── test/                # Unit test menyeluruh (Vitest)
├── apps/
│   ├── worker/                  # Backend Hono API + Migrasi D1
│   │   ├── migrations/
│   │   │   ├── 0001_init.sql
│   │   │   ├── 0002_invites.sql
│   │   │   └── 0003_session_epoch.sql
│   │   └── src/
│   │       ├── index.ts
│   │       ├── lib/             # auth, crypto, fiscal, rateLimit
│   │       └── routes/          # auth, admin, profiles, ledgers, certificates, receipts, zakat
│   └── web/                     # Frontend React + Vite + PWA
│       ├── public/
│       │   └── manifest.webmanifest
│       └── src/
│           ├── sw.ts            # Service Worker (tiada silent reload)
│           ├── theme/           # Token warna Binance (Dark/Light)
│           └── pages/
└── docs/                        # Dokumentasi modular pembangunan
```

## Peta Dokumentasi

Dokumentasi ini telah dipecahkan kepada 8 fail Markdown berasingan mengikut fungsi dan peranan pembangunan (*backend*, *frontend*, *finance core*, *DevOps/self-host*, dan *QA*).

| Fail | Laluan | Tajuk | Tujuan Pembangunan |
| --- | --- | --- | --- |
| Fail 1 | `README.md` | [Rimbun — PWA Pelaburan Dana Harga Tetap (Self-Hosted Cloudflare)](README.md) | Gambaran keseluruhan, penafian & struktur monorepo |
| Fail 2 | `docs/01-PRODUCT-SPEC.md` | [Spesifikasi Produk & Kawalan Akses](docs/01-PRODUCT-SPEC.md) | Statement of Intent, skop & kawalan akses (RBAC) |
| Fail 3 | `docs/02-FINANCE-ENGINE.md` | [Spesifikasi Enjin Kewangan (finance-core)](docs/02-FINANCE-ENGINE.md) | Spesifikasi `packages/finance-core` (BMB, Zakat, Unjuran) |
| Fail 4 | `docs/03-ARCHITECTURE-AND-DB.md` | [Seni Bina Cloudflare & Skema D1](docs/03-ARCHITECTURE-AND-DB.md) | Seni bina Single Worker, `wrangler.jsonc` & skema D1 |
| Fail 5 | `docs/04-API-AND-AI-RECEIPTS.md` | [Kontrak API & Aliran Resit AI](docs/04-API-AND-AI-RECEIPTS.md) | Kontrak REST API & aliran OCR Resit (R2 + Workers AI) |
| Fail 6 | `docs/05-UI-DESIGN-AND-PWA.md` | [Sistem Reka Bentuk UI & PWA](docs/05-UI-DESIGN-AND-PWA.md) | Token tema Binance (Dark/Light) & polisi PWA |
| Fail 7 | `docs/06-SELFHOST-RUNBOOK.md` | [Runbook Operasi & Self-Host](docs/06-SELFHOST-RUNBOOK.md) | Panduan pemasangan, CI Cloudflare, migrasi & naik taraf |
| Fail 8 | `docs/07-ROADMAP-AND-QA.md` | [Pelan MVP & Senarai Semak QA](docs/07-ROADMAP-AND-QA.md) | Fasa MVP, senarai semak ujian kritikal & rujukan |
| Fail 9 | `docs/08-SYSTEM-ANALYSIS.md` | [Analisis Sistem Dilaksanakan](docs/08-SYSTEM-ANALYSIS.md) | Analisis pelaksanaan, bukti ujian, penemuan & status penyelesaian |

## Pelaksanaan & Pratonton Antara Muka

Aplikasi telah dilaksanakan sebagai monorepo: `apps/worker` (Hono API + migrasi D1), `apps/web` (React + Vite + PWA), `packages/finance-core` (BMB, zakat, unjuran) dan `scripts/` (deploy, sandaran D1, ikon).

- [ui-preview/index.html](ui-preview/index.html) — galeri tangkapan skrin antara muka dan demo tempatan.
- [ui-preview/README.md](ui-preview/README.md) — nota pratonton, kredensial demo dan cara menjalankan semula.
- [docs/08-SYSTEM-ANALYSIS.md](docs/08-SYSTEM-ANALYSIS.md) — analisis pelaksanaan: seni bina, model data, keselamatan, keputusan ujian, penemuan dan log penyelesaian.
