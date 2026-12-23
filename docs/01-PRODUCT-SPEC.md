# Spesifikasi Produk & Kawalan Akses

> **Tujuan Pembangunan:** Rujukan skop produk, keperluan perniagaan, batasan (*out-of-scope*), serta model pengguna & kawalan akses (RBAC).

## 1. Pernyataan Niat (*Statement of Intent*)

- **Hasil (*Outcome*):** PWA *self-hosted* berasaskan **satu Cloudflare Worker** (API + SPA) dengan *binding* **D1, KV, R2, dan Workers AI** dalam konfigurasi Wrangler. Mengurus lejar **6 dana harga tetap** (boleh ditambah bila-bila masa, had 1 lejar setiap dana per profil) serta **sijil pembiayaan (ASBF)** (nilai sijil dan dividen). Menyokong muat naik resit untuk *auto-fill* borang (Workers AI + R2), pengiraan dividen tepat berdasarkan **Purata Baki Minimum Bulanan (12 bulan)** mengikut tahun kewangan dana (*default preset* FY2026 boleh ubah + pilihan **Kelas A / Kelas B** per lejar), **kalkulator & ringkasan zakat tahunan** khusus Kelas A (dengan kategori pengeluaran **Bayaran Zakat**), serta unjuran fleksibel **1 hingga 100 tahun**.
- **Tema & UI:** Palet reka bentuk gaya **Binance** (*dark-first*, aksen kuning keemasan, semantik hijau/merah, permukaan rata, dan pilihan *toggle Light Mode*).
- **Pengguna & Akaun:** Pengguna pertama automatik menjadi `ADMIN` dan pendaftaran awam ditutup. Pengguna baharu hanya ditambah oleh `ADMIN`. Menyokong profil peribadi dan **sub-profil anak** dengan perkongsian **`VIEW_ONLY`** serta pemindahan (**transfer**) menjadi akaun utama apabila anak dewasa.
- **Kekangan Utama:** Wajib kekal dalam **Cloudflare Free Tier (RM0/bulan)**, seni bina **satu Worker (API + SPA)**, tetapan CI di papan pemuka Cloudflare, dan tiada *silent reload* pada kemas kini PWA.

## 2. Ukuran Kejayaan (*Success Metrics*)

1. Boleh muat naik resit dari telefon untuk *pre-fill* rekod dengan pantas.
2. Memaparkan anggaran dividen tahun semasa yang tepat (BMB + Kelas A/B + kadar *preset* boleh ubah).
3. Memaparkan ringkasan anggaran zakat Kelas A dan menyokong kategori pengeluaran `Bayaran Zakat`.
4. Boleh melaras tempoh unjuran secara fleksibel dari **1 hingga 100 tahun**.
5. Boleh berkongsi sub-profil anak secara *view-only* dan menyerahkannya menjadi akaun utama.
6. Boleh memasang dan mengemas kini *instance* Cloudflare dengan selamat tanpa *silent reload*.

## 3. Di Luar Skop (*Out of Scope*)

1. Dana harga berubah (siri ASN / penjejakan harga harian NAV).
2. Kiraan pinjaman penuh ASBF (jadual amortisasi ansuran bulanan, kadar keuntungan bank, baki prinsipal pinjaman, dan *surrender value*).
3. Tolakan zakat secara automatik daripada graf unjuran 1–100 tahun bagi akaun Kelas A.
4. *Silent reload* atau muat semula paksa bagi kemas kini PWA.
5. Akses suntingan bersama (*co-edit*) pada sub-profil anak yang dikongsi.
6. Integrasi terus (*scraping* / API tidak rasmi) ke portal pihak ketiga.
7. Pendaftaran awam secara terbuka.
8. Instrumen pelaburan lain seperti KWSP, Tabung Haji, saham, atau kripto.

## 4. Pengurusan Pengguna & Kawalan Akses (RBAC)

### 4.1 Model *Bootstrap Admin*

- **Keadaan Kosong (*Empty State*):** Apabila jadual `users` mempunyai 0 rekod, halaman `/setup` dibuka untuk mencipta akaun `ADMIN` pertama.
- **Kunci Pendaftaran:** Sebaik sahaja `ADMIN` pertama dicipta, endpoint pendaftaran awam dikunci secara kekal (`403 Forbidden`).
- **Penambahan Pengguna:** Hanya `ADMIN` boleh menambah pengguna baharu (kata laluan sementara wajib tukar pada log masuk pertama, atau pautan jemputan *one-time token* 24 jam).

### 4.2 Hierarki Profil & Pengasingan Data

- Setiap pengguna memiliki **1 Profil Utama** (`type = 'SELF'`) dan **0 atau lebih Sub-Profil Anak** (`type = 'CHILD'`).
- Data profil dan lejar setiap pengguna terasing sepenuhnya daripada pengguna lain (termasuk `ADMIN`, kecuali pengurusan akaun sistem asas).

### 4.3 Perkongsian *View-Only* (Pasangan / Keluarga)

- Pemilik sub-profil anak boleh berkongsi akses **`VIEW_ONLY`** kepada pengguna berdaftar lain dalam *instance* yang sama.
- Penerima akses `VIEW_ONLY` boleh melihat baki, lejar, sejarah transaksi, resit, anggaran dividen, dan simulasi unjuran, tetapi **disekat** (**`403 Forbidden`**) daripada sebarang operasi tulis (`POST`, `PATCH`, `DELETE`).
- Pemilik boleh membatalkan (*revoke*) akses pada bila-bila masa.

### 4.4 Pemindahan (*Transfer*) Sub-Profil Menjadi Akaun Utama

1. Pemilik asal memilih tindakan **Serah Sub-Profil** kepada akaun pengguna anak yang telah dicipta/dijemput.
2. Sistem menukar `owner_user_id` kepada ID pengguna anak dan mengubah `type` daripada `'CHILD'` kepada `'SELF'`.
3. Semua lejar, sejarah transaksi, sijil pembiayaan, dan fail resit R2 kekal utuh tanpa kehilangan sejarah BMB.
4. Semua perkongsian *view-only* terdahulu dibatalkan secara automatik, dan peristiwa direkodkan dalam `audit_logs`.
