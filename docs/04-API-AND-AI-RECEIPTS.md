# Kontrak API & Aliran Resit AI

> **Tujuan Pembangunan:** Rujukan pembangunan *backend* (`apps/worker`) dan integrasi *frontend* (`apps/web`) bagi kontrak REST API dan aliran pemprosesan resit AI.

## 1. Kontrak REST API (`/api/*`)

Semua endpoint menggunakan JSON dan dilindungi *signed HttpOnly session cookie* kecuali endpoint awam: `GET /api/health`, `GET /api/funds`, `GET /api/auth/status`, `GET /api/auth/invite/:token`, `POST /api/auth/lookup`, `POST /api/auth/setup`, `POST /api/auth/login`, `POST /api/auth/setup-account`, `POST /api/auth/accept-invite` dan `GET /api/system/version`. Pengguna dengan `must_change_password = 1` hanya boleh memanggil `GET /api/auth/status`, `POST /api/auth/change-password`, `POST /api/auth/logout` dan `GET /api/system/version`; endpoint lain pulangkan `403` dengan kod `PASSWORD_CHANGE_REQUIRED`. Semua respons membawa header keselamatan (CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), dan permintaan tulis (POST/PATCH/PUT/DELETE) dengan header `Origin` yang berbeza asal ditolak `403`.

| Kategori | Kaedah & Laluan | Penerangan & Peraturan |
| --- | --- | --- |
| **Auth** | `GET /api/auth/status` | Semak `needsSetup: boolean` (jika `users` = 0) dan status sesi aktif. |
| | `POST /api/auth/setup` | Cipta `ADMIN` pertama. Dikunci kekal (`403`) selepas akaun pertama wujud. |
| | `POST /api/auth/lookup` | Semak keadaan emel untuk aliran log masuk berasaskan emel: `new` (belum didaftarkan), `ready` (akaun aktif) atau `none` (tiada akaun). Tidak mendedahkan kata laluan. |
| | `POST /api/auth/login` | Log masuk pengguna (dilindungi *rate-limit* KV). Akaun `is_pending = 1` dipulangkan `409 PASSWORD_SETUP_REQUIRED`. |
| | `POST /api/auth/setup-account` | Akaun utama keluarga yang dicipta ADMIN menetapkan kata laluan pada log masuk pertama; mengaktifkan akaun dan mencipta sesi. `409 ACCOUNT_ALREADY_SETUP` jika sudah aktif. |
| | `POST /api/auth/logout` | Tamatkan sesi dan kosongkan *cookie*. |
| | `POST /api/auth/change-password` | Tukar kata laluan; menaikkan `session_epoch` dan membatalkan sesi lain. |
| | `POST /api/auth/accept-invite` | Aktifkan akaun daripada pautan jemputan. |
| **Tetapan** | `GET / PATCH /api/settings` | Tema, **bahasa (`ms` / `en`)**, nisab, kadar zakat dan kaedah zakat pengguna. |
| **Keluarga** | `GET /api/family/accounts` | Senarai akaun utama keluarga yang dicipta oleh pentadbir (`ADMIN` sahaja). |
| | `POST /api/family/accounts` | Cipta **akaun utama keluarga** (`displayName`, `email`, `birthDate?`) dengan `is_pending = 1`, profil `SELF` dan tetapan lalai; pengguna menetapkan kata laluan pada log masuk pertama. Emel berulang → `409`. |
| | `PATCH /api/family/accounts/:id` | Kemas kini nama, emel atau tarikh lahir akaun utama keluarga (milik pentadbir). |
| **Pentadbir** | `GET /api/admin/users` | Senarai pengguna (`ADMIN` sahaja). |
| | `POST /api/admin/users` | Tambah pengguna baharu / jana pautan jemputan (`ADMIN` sahaja). |
| | `PATCH /api/admin/users/:id` | Aktif/nyahaktif, tukar peranan atau reset kata laluan (reset membatalkan sesi sasaran). |
| **Profil** | `GET /api/profiles` | Pulangkan profil utama, sub-profil anak sendiri, dan sub-profil kongsi (`VIEW_ONLY`). |
| | `POST /api/profiles` | Cipta sub-profil anak baharu (`type = 'CHILD'`). |
| | `POST /api/profiles/:id/shares` | Kongsi sub-profil anak secara `VIEW_ONLY` kepada pengguna lain. |
| | `DELETE /api/profiles/:id/shares/:userId` | Batalkan akses `VIEW_ONLY`. |
| | `POST /api/profiles/:id/transfer` | Pindahkan sub-profil anak menjadi akaun utama (`SELF`) kepada pengguna sasaran. |
| **Lejar** | `GET /api/funds` | Katalog 6 dana harga tetap & kadar *preset* FY2026. |
| | `POST /api/profiles/:id/ledgers` | Tambah lejar dana (pulangkan `409 Conflict` jika dana sudah wujud pada profil tersebut). |
| | `PATCH /api/ledgers/:id` | Kemas kini Kelas A/B, kadar dividen *custom*, atau sasaran bulanan. |
| | `GET /api/ledgers/:id/transactions` | Senarai transaksi dan pecahan BMB bulanan bagi tahun kewangan dipilih. |
| | `POST /api/ledgers/:id/transactions` | Rekod transaksi (`DEPOSIT`, `WITHDRAWAL`, `ZAKAT_PAYMENT`, `OPENING_BALANCE`, `DIVIDEND_REINVEST`). |
| | `PATCH /api/ledgers/:id/transactions/:transactionId` | Kemas kini separa transaksi (`txnType`, `amountRm`, `txnDate`, `referenceNo`, `notes`, `receiptId`) dan kira semula BMB/dividen. |
| **Sijil** | `GET / POST / PATCH / DELETE /api/certificates` | Pengurusan sijil pembiayaan (ASBF) bagi profil pengguna. |
| **Resit AI** | `POST /api/receipts/extract` | Muat naik multipart ke R2, jalankan Workers AI OCR, dan pulangkan draf JSON *pre-fill*. |
| | `GET /api/receipts/:id/file` | Alirkan fail resit dari R2. Jika resit dipautkan kepada transaksi, akses ikut pemilik/perkongsian profil semasa; jika belum dipautkan, hanya pemuat naik. |
| | `DELETE /api/receipts/:id` | Padam resit (R2 + rekod DB) oleh pemilik profil atau pemuat naik jika belum dipautkan; ditulis ke audit log. |
| **Zakat** | `GET /api/zakat/summary` | Ringkasan anggaran zakat tahunan bagi semua pegangan Kelas A yang boleh diakses (milik + dikongsi) mengikut `user_settings`; setiap item membawa `profileId` untuk skop profil di klien. |
| **Sistem** | `GET /api/health` | Semakan kesihatan awam (`ok`, `service`). |
| | `GET /api/system/version` | *Advisory version endpoint*: `currentVersion`, `latestVersion`, `releaseUrl`, `updateAvailable` (cache KV 6 jam). |

## 2. Aliran Muat Naik Resit & *Auto-Fill* (R2 + Workers AI)

1. **Pemampatan Klien:** SPA memampatkan imej resit (lebar maks 1600px, kualiti 80%) sebelum hantar ke `POST /api/receipts/extract`.
2. **Simpanan R2:** Worker menyimpan fail pada kekunci terasing `receipts/{user_id}/{uuid}.{ext}` dan mencipta rekod `receipts`.
3. **Ekstraksi Workers AI:** Worker memanggil model *vision* (cth. `@cf/meta/llama-3.2-11b-vision-instruct`) dengan arahan output JSON ketat sahaja:

   ```json
   {
     "fund_code": "ASB | ASB2 | ASB3_DIDIK | ASM | ASM2_WAWASAN | ASM3 | null",
     "txn_type": "DEPOSIT | WITHDRAWAL | null",
     "amount_rm": 500.00,
     "txn_date": "2026-04-01",
     "reference_no": "REF202604019981",
     "confidence": 0.92
   }
   ```

4. **Pengesahan Manusia (*Human-in-the-Loop*):** Borang transaksi di SPA diisi automatik (*pre-filled*). Pengguna wajib menyemak tarikh (terutamanya 1hb vs selepas 1hb) dan jumlah sebelum menekan **Simpan Transaksi**.
5. ***Graceful Fallback*:** Jika Workers AI gagal atau melebihi kuota harian, fail tetap disimpan dalam R2 dengan `ai_status = 'FAILED'` dan borang dibuka secara manual tanpa menyekat aliran pengguna.
