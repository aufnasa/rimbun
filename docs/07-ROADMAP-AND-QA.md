# Pelan MVP & Senarai Semak QA

> **Tujuan Pembangunan:** Pelan pelaksanaan pembangunan MVP berfasa, senarai semak kriteria penerimaan (*acceptance criteria*), dan senarai sumber rujukan domain.

## 1. Pelan Pembangunan MVP (5 Fasa)

- **Fasa 1 — Asas Monorepo, Auth & Skema D1:** Persediaan `wrangler.jsonc`, migrasi `0001_init.sql`, bootstrap `ADMIN` pertama, log masuk selamat, dan pengurusan pengguna.
- **Fasa 2 — Katalog Dana, Lejar & Enjin BMB:** Pakej `packages/finance-core`, CRUD lejar (had 1 per dana per profil), sijil pembiayaan (`financing_certificates`), transaksi (`DEPOSIT`, `WITHDRAWAL`, `ZAKAT_PAYMENT`), dan kiraan dividen BMB + Kelas A/B.
- **Fasa 3 — Muat Naik Resit AI & Kalkulator Zakat Kelas A:** Pemampatan imej klien, aliran R2 + Workers AI JSON *auto-fill*, borang pengesahan pengguna, serta modul kalkulator & ringkasan zakat tahunan Kelas A.
- **Fasa 4 — Unjuran 1–100 Tahun, Sub-Profil Anak & Tema Binance:** Graf unjuran interaktif, pengurusan sub-profil anak, perkongsian `VIEW_ONLY`, aliran *transfer* sub-profil ke akaun utama, dan pemakaian penuh token UI tema Binance (Dark/Light).
- **Fasa 5 — Kemas Kini PWA, Version Advisory & Runbook:** Service Worker tanpa *silent reload*, endpoint `/api/system/version` (KV cache), skrip `deploy.mjs` (*fresh-install fallback*), dan semakan penuh prosedur naik taraf.

## 2. Senarai Semak Kes Ujian Kritikal (*Acceptance Criteria*)

1. **Logik BMB Tarikh 1hb:** Caruman RM1,000 pada `2026-03-01` menaikkan BMB bulan Mac; caruman RM1,000 pada `2026-03-02` hanya menaikkan BMB bermula bulan April.
2. **Logik Pengeluaran:** Pengeluaran RM500 pada `2026-05-28` serta-merta menurunkan BMB bulan Mei.
3. **Syarat Minimum 1 Unit:** Jika baki akhir pada hari terakhir tahun kewangan ialah RM0.00, anggaran dividen mesti RM0.00.
4. **Potongan Kelas B:** Lejar Kelas B mengira tepat 97.43% daripada dividen kasar dan tidak dimasukkan dalam jumlah wajib bayar sendiri kalkulator zakat Kelas A.
5. **Had 1 Lejar Per Dana:** Percubaan mencipta lejar kedua bagi kod dana yang sama di bawah profil yang sama ditolak (`409 Conflict`).
6. **Pengasingan *View-Only*:** Pengguna pasangan dengan akses `VIEW_ONLY` menerima `403 Forbidden` jika cuba memanggil `POST`/`PATCH`/`DELETE` pada lejar sub-profil tersebut.
7. **Pemindahan Sub-Profil:** Selepas *transfer*, pemilik baharu melihat semua sejarah transaksi terdahulu, manakala pemilik lama kehilangan akses suntingan serta-merta.
8. **Kemas Kini PWA:** Pemasangan versi baharu memaparkan sepanduk pengesahan kemas kini dan tidak memuat semula tab secara automatik.

## 3. Rujukan Domain & Reka Bentuk

- [Prospectus, Product Highlights Page, Funds - Amanah Saham Nasional Berhad (ASNB)](https://new-corp.myasnb.com.my/V2/asnbv2_2funds.php)
- [Pengagihan Pendapatan ASB - Amanah Saham Nasional Berhad (ASNB) - myASNB](https://new-corp.myasnb.com.my/V2/ASBIncomeDistribution.php)
- [Dana Harga Tetap ASNB: Mengapa Unit ASB dan ASM Habis - iMoney](https://www.imoney.my/ms/articles/dana-harga-tetap-asnb-panduan-asb-asm)
- [ASNB Funds Compared By Dividends And Who Can Invest - RinggitPlus](https://ringgitplus.com/en/guides/asnb-funds-compared-by-dividends-and-who-can-invest/)
- [ASB umum dividen 6.00 sen seunit, tertinggi dalam tujuh tahun - Portal Berita RTM](https://berita.rtm.gov.my/niaga/senarai-berita-niaga/senarai-artikel/asb-umum-dividen-6-00-sen-seunit-tertinggi-dalam-tujuh-tahun/)
- [Dividen ASB 2026 — 6.00 Sen Seunit, Tarikh & Kalkulator - Calculator Malaysia](https://calculatormalaysia.com/investment/asb-dividend-calculator-malaysia/)
- [Kalkulator Dividen ASB 2026 (6.00 sen) – ASB Calculator - Dividen.my](https://dividen.my/kalkulator-asb)
- [Dividen ASB 2026: 6.00 Sen, Bila Masuk dan Berapa Peratus Tahun Lepas | Rates.my](https://rates.my/berita/dividen-asb-2026)
- [Cara Kira Dividen & Nisab - Kalkulator Zakat ASB Selangor 2026](https://kalkulatorzakat.com.my/cara-kira-zakat-asb/)
- [Zakat ASB 2026: Cara Kira, 2.5% vs 2.57% & Bila Bayar](https://bayarzakat2u.com.my/apakah-zakat-simpanan-asb-dan-bila-ia-perlu-dibayar/)
- [Bayar Zakat ASB guna kaedah al-Mustaghallat - ASNB Academy](https://www.asnbacademy.com.my/ms/posts/bayar-zakat-asb-kaedah-al-mustaghallat)
- [Kalkulator Zakat ASB Financing (ASBF) Selangor | KalkulatorZakat](https://kalkulatorzakat.com.my/cara-kira-zakat-asb-financing/)
- [Binance — DESIGN.md - explainx.ai](https://explainx.ai/designs/voltagent-awesome-design-md/binance/design-md)
- [Binance Color Palette | HEX, RGB & HSL](https://www.onlinepalette.com/binance/)
