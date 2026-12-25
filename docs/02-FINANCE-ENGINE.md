# Spesifikasi Enjin Kewangan (finance-core)

> **Tujuan Pembangunan:** Spesifikasi logik teras untuk pakej `packages/finance-core` (TypeScript tulen, dikongsi antara Worker API dan SPA klien).

## 1. Katalog 6 Dana Harga Tetap (*Default Preset* FY2026)

Semua dana beroperasi pada nilai tetap RM1.00 seunit. Had sistem ialah **maksimum 1 lejar bagi setiap kod dana per profil**. Nilai kadar di bawah ialah *default preset* yang boleh diubah suai oleh pengguna pada setiap lejar:

| Kod Dana | Nama Rujukan Dana | Tahun Kewangan Tamat | Tarikh Dividen Dikredit | Had Individu | Preset FY2026 (Kelas A) | Anggaran Kelas B (-2.57%) |
| --- | --- | --- | --- | --- | --- | --- |
| `ASB` | Amanah Saham Bumiputera | 31 Disember | 1 Januari | RM300,000 | 6.00 sen | ~5.85 sen |
| `ASB2` | Amanah Saham Bumiputera 2 | 31 Mac | 1 April | RM300,000 | 5.50 sen | ~5.36 sen |
| `ASB3_DIDIK` | Amanah Saham Bumiputera 3 Didik | 30 Jun | 1 Julai | Tiada had tetap | 5.50 sen | ~5.36 sen |
| `ASM` | Amanah Saham Malaysia | 31 Mac | 1 April | Tiada had tetap | 5.00 sen | ~4.87 sen |
| `ASM2_WAWASAN` | Amanah Saham Malaysia 2 - Wawasan | 31 Ogos | 1 September | Tiada had tetap | 5.00 sen | ~4.87 sen |
| `ASM3` | Amanah Saham Malaysia 3 | 30 September | 1 Oktober | Tiada had tetap | 5.00 sen | ~4.87 sen |

*Nota Implementasi:* Enjin BMB wajib menjana tetingkap 12 bulan berdasarkan `fy_end_month` dan `fy_end_day` setiap dana, bukannya kalendar Januari–Disember secara pukul rata.

## 2. Enjin Pengiraan Dividen — Purata Baki Minimum Bulanan (BMB)

### Formula Teras

$$\text{Dividen Kasar} = \left(\frac{\sum_{m=1}^{12} \text{BMB}_m}{12}\right) \times \left(\frac{r}{100}\right)$$

Di mana $\text{BMB}_m$ ialah Baki Minimum Bulanan bagi bulan ke-$m$ dalam kitaran tahun kewangan dana, dan $r$ ialah kadar agihan pendapatan (dalam sen seunit / peratus, contohnya 6.00).

### Peraturan Logik Perniagaan (`src/bmb.ts`)

1. **Definisi BMB:** Baki terendah yang direkodkan antara **1hb hingga hari terakhir** bulan tersebut.
2. **Caruman (Deposit):**
   - Caruman pada **1hb** (dan dikekalkan hingga hujung bulan) **serta-merta menaikkan BMB bulan semasa**.
   - Caruman pada **2hb hingga hujung bulan** hanya menaikkan BMB bermula **bulan berikutnya**.
3. **Pengeluaran (`WITHDRAWAL` / `ZAKAT_PAYMENT`):**
   - Sebarang pengeluaran pada **bila-bila tarikh** dalam bulan tersebut terus menurunkan baki dan mengurangkan BMB bulan semasa jika baki baharu lebih rendah daripada baki minimum sebelumnya dalam bulan itu.
4. **Syarat Minimum 1 Unit:**
   - Jika baki pada hari terakhir tahun kewangan adalah kurang daripada 1 unit (RM1.00), dividen bagi tahun kewangan tersebut adalah **RM0.00**.
5. **Pengkreditan Dividen (Manual):**
   - Sistem **tidak** menyiarkan dividen secara automatik. Pengguna merekod dividen yang dikreditkan sebagai transaksi `DIVIDEND_REINVEST` (atau `DEPOSIT`) pada tarikh kredit, biasanya **1hb selepas tahun kewangan tamat**, supaya ia terus menyumbang kepada BMB bulan pertama tahun kewangan baharu.
6. **Kelas A vs Kelas B:**
   - **Kelas A (Kasar):** Tiada potongan zakat automatik ($\text{Dividen} = \text{Dividen Kasar}$).
   - **Kelas B (Bersih):** Potongan zakat 2.57% ke atas agihan pendapatan sahaja: $\text{Dividen Bersih (Kelas B)} = \text{Dividen Kasar} \times (1 - 0.0257) = \text{Dividen Kasar} \times 0.9743$
7. **Anggaran Tahun Semasa (*YTD + Projected FY*):**
   - Bulan berlalu menggunakan BMB sebenar daripada transaksi.
   - Bulan hadapan menyokong 2 mod: **Mod Konservatif** (baki semasa kekal tanpa caruman baharu) dan **Mod Konsisten** (menambah `monthly_target_rm` setiap bulan).

## 3. Sijil Pembiayaan / ASBF (`financing_certificates`)

- Model ringkas: hanya merekodkan `label`, `fund_code`, `certificate_value_rm`, `start_date`, `zakat_class`, `custom_dividend_rate`, dan `is_active`.
- Dividen dikira berdasarkan nilai penuh sijil bagi setiap bulan aktif dalam tahun kewangan dana tersebut.

## 4. Kalkulator & Ringkasan Zakat Tahunan (`src/zakat.ts`)

- Hanya mengira pegangan **Kelas A** (lejar Kelas B ditandakan sebagai *Zakat Dividen Ditolak Automatik*).
- **Skop profil:** Ringkasan Zakat mengikut profil aktif daripada menu avatar; `Semua profil` menggabungkan pegangan milik dan dikongsi. Bagi skop satu profil, klien mengira semula ringkasan daripada item profil tersebut menggunakan enjin yang sama.
- Nilai **Nisab Negeri** (contoh *default* LZS Jul–Dis 2026: **RM38,748**) dan **Kadar Zakat** (2.5% Hijri / 2.577% Masihi) boleh diubah dalam `user_settings`.

| Jenis Pegangan (Kelas A) | Kaedah | Formula | Syarat Kelayakan |
| --- | --- | --- | --- |
| **Akaun Tunai** | Harta / Simpanan (`HARTA`) | $Z = \text{Kadar} \times (\text{Baki Modal} + \text{Dividen})$ | Cukup Haul (354 hari dari transaksi pertama) & Jumlah $\geq$ Nisab |
| **Akaun Tunai** | *al-Mustaghallat* (`MUSTAGHALLAT`) | $Z = \text{Kadar} \times \text{Dividen}$ | Berdasarkan hasil dividen tahunan |
| **Sijil Pembiayaan (ASBF)** | Hasil Sahaja | $Z = \text{Kadar} \times (\text{Dividen} - \text{Tunggakan jika ada})$ | Modal milik bank; zakat atas dividen sahaja |

- **Haul:** Setiap pegangan tunai mula dikira haul pada tarikh transaksi pertama lejar. Pegangan yang belum cukup 354 hari ditanda *Belum Cukup Haul* dalam UI dan dikecualikan daripada asas `HARTA`. Sijil ASBF menggunakan bilangan bulan aktif (12 bulan = cukup haul).

- **Polisi Integrasi:** Zakat Kelas A **tidak** ditolak secara automatik daripada graf unjuran. Jika pengguna mengeluarkan wang dari lejar untuk membayar zakat, ia direkodkan sebagai transaksi `ZAKAT_PAYMENT` yang melaraskan baki dan BMB sebenar.

## 5. Enjin Unjuran Fleksibel 1–100 Tahun (`src/projection.ts`)

- **Julat:** 1 hingga 100 tahun (*slider*, input angka, dan pintasan `5T`, `10T`, `15T`, `20T`, `30T`, `40T`, `50T`, `100T`).
- **Skop:** Mengikut profil aktif daripada menu avatar — semua profil yang boleh diakses (milik + kongsi) atau satu profil milik/kongsi (nilai baki awal diisi automatik daripada skop). Unjuran per-lejar belum ada dalam UI.
- **Parameter *What-If*:** Baki semasa, caruman bulanan, tarikh caruman (1hb vs selepas 1hb), kadar dividen, Kelas A/B, dan mod kompaun (100% labur semula vs keluarkan dividen).
- **Output:** Data siri untuk *Stacked Area Chart* (**Modal Dicarum** vs **Dividen Terkumpul**) serta jadual tahun-demi-tahun boleh eksport ke CSV.
