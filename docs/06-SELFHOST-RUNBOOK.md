# Runbook Operasi & Self-Host

> **Tujuan Pembangunan:** Panduan operasi (*DevOps / Self-Hosting*) untuk pemasangan pertama, konfigurasi CI di Cloudflare, migrasi D1, naik taraf, dan pengendalian *mirror repo*.

## 1. Pemasangan Pertama (*First Install / Deploy to Cloudflare*)

1. Semua *binding* (**D1, KV, R2, AI**) diisytiharkan dalam `wrangler.jsonc` bagi membolehkan *auto-provision* oleh Cloudflare.
2. Skrip `scripts/deploy.mjs` (*workspace-aware*) mengendalikan kedua-dua laluan:
   - **Laluan Naik Taraf (Normal):** Menjalankan `npx wrangler d1 migrations apply DB --remote` **sebelum** `npx wrangler deploy`.
   - **Laluan *Fresh-Install Fallback*:** Jika pangkalan data belum di-*provision*, skrip menjalankan `npx wrangler deploy` terlebih dahulu untuk mencetuskan *auto-provision binding*, diikuti serta-merta oleh `npx wrangler d1 migrations apply DB --remote`.

## 2. Tetapan CI di Cloudflare (Monorepo)

Tetapan CI diletakkan di papan pemuka **Cloudflare Workers Builds** (bukan fail CI keras dalam repo):

- **Root directory:** `/` (direktori akar yang mengandungi `pnpm-workspace.yaml` dan `wrangler.jsonc`)
- **Build command:** `pnpm install --frozen-lockfile && pnpm run build`
- **Deploy command:** `pnpm run deploy:ci`

## 3. *Advisory Version Endpoint* (GitHub Releases + KV Cache)

- `GET /api/system/version` menyemak `https://api.github.com/repos/{GITHUB_REPO}/releases/latest`.
- Hasil dicache dalam KV di bawah kekunci `system:latest_release` dengan **TTL 6 jam (21,600 saat)**.
- Memaparkan lencana makluman versi baharu kepada semua pengguna yang log masuk di bahagian Tetapan tanpa melakukan naik taraf automatik.

## 4. Prosedur Naik Taraf Operator (*Standard Upgrade Workflow*)

1. **Sandaran D1 (*Backup*):**

   ```bash
   npx wrangler d1 export rimbun-db --remote --output="./backups/rimbun-backup-$(date +%Y%m%d-%H%M).sql"
   ```

2. **Tarik Kod Terkini (*Pull Canonical Repo*):**

   ```bash
   git fetch upstream --tags
   git pull upstream main
   ```

3. **Jalankan Migrasi Bernombor:**

   ```bash
   npx wrangler d1 migrations apply DB --remote
   ```

4. **Bina & *Deploy*:**

   ```bash
   pnpm run build && pnpm run deploy
   ```

5. **Pengesahan (*Verify*):**
   - Semak `GET /api/system/version` sepadan dengan versi baharu.
   - Semak log masuk, baki lejar, dan kiraan BMB pada satu akaun rujukan.
   - Sahkan sepanduk kemas kini PWA muncul di telefon dan tiada *silent reload*.

## 5. Pengendalian *Mirror Repo* (Sejarah Git Tidak Berkaitan)

Jika pemasangan awal menggunakan *Deploy to Cloudflare* menghasilkan *mirror repo* dengan sejarah import berasingan dan anda tidak dapat menyambungkan Workers Builds terus ke canonical repo:

- **Pilihan A (Disyorkan):** Sambungkan Cloudflare Workers Builds terus kepada *canonical repo* (atau *fork* rasmi) untuk menghapuskan keperluan penyegerakan *mirror*.
- **Pilihan B (Kekalkan Mirror Repo):** Gunakan workflow `.github/workflows/sync-from-upstream.yml`. Fail ini berada dalam repo canonical dan turut disalin ke repo deployment; ia hanya berjalan di repo deployment selepas diaktifkan.

### 5.1 Mengaktifkan penyegerakan automatik

1. Pastikan repo canonical **awam**; workflow mengklon `main` upstream tanpa token.
2. Dalam repo deployment (bukan repo canonical), tetapkan pemboleh ubah repositori:

   ```bash
   gh variable set RIMBUN_SYNC_ENABLED --repo <pemilik>/<repo-deployment> --body true
   # Pilihan; nilai lalai ialah aufnasa/rimbun
   gh variable set RIMBUN_UPSTREAM_REPO --repo <pemilik>/<repo-deployment> --body aufnasa/rimbun
   ```

3. Jalankan penyegerakan pertama serta-merta, atau tunggu jadual setiap 30 minit:

   ```bash
   gh workflow run sync-from-upstream.yml --repo <pemilik>/<repo-deployment>
   ```

4. Semak **Actions → Sync deployment repo** pada repo deployment.

Setiap run:

- mengklon `https://github.com/<RIMBUN_UPSTREAM_REPO>` (awam, tanpa token);
- mengambil `wrangler.jsonc` semasa repo deployment dan **mengekalkannya** — ID D1 (`database_id`), ID KV (`id`), `preview_bucket_name` R2, `GITHUB_REPO`, `APP_VERSION` dan vars lain;
- tidak melakukan apa-apa jika pokok fail sudah sama dengan upstream;
- jika ada perubahan, membuat komit di atas `main` upstream dan menolak dengan `--force-with-lease` ke repo deployment (sejarah `main` repo deployment ditulis semula kepada sejarah upstream + komit pengekalan konfigurasi);
- membolehkan Cloudflare Workers Builds membina semula deployment selepas push.

**Penting:** Kerana `wrangler.jsonc` dikekalkan sepenuhnya, perubahan upstream pada fail itu (binding atau vars baharu) tidak disalin secara automatik. Gabungkan perubahan tersebut secara manual ke `wrangler.jsonc` repo deployment apabila perlu.

Workflow ini juga berada dalam repo canonical dan tidak aktif di sana kerana `RIMBUN_SYNC_ENABLED` tidak ditetapkan. Jangan tetapkan pemboleh ubah itu di repo canonical. Fork yang ingin menggunakan dirinya sebagai repo deployment boleh menetapkannya; workflow hanya mengklon upstream awam dan menolak ke repo di mana ia berjalan.

### 5.2 Fail workflow dan PAT

GitHub tidak membenarkan `GITHUB_TOKEN` (token GitHub App) mencipta atau mengemas kini fail di bawah `.github/workflows/`. Jika upstream mengubah fail workflow, tetapkan `RIMBUN_SYNC_TOKEN` di repo deployment kepada *fine-grained PAT* dengan **Contents: Read and write** dan **Workflows: Read and write** pada repo deployment:

```bash
gh secret set RIMBUN_SYNC_TOKEN --repo <pemilik>/<repo-deployment>
```

Workflow mengesan perubahan fail workflow sebelum push dan menghentikan job dengan mesej ralat yang jelas jika PAT tiada. Tanpa PAT, fail workflow perlu diselaraskan secara manual (atau jalankan semula selepas menambah PAT).

**Minit Actions:** jadual 30 minit dalam repo deployment persendirian menggunakan kira-kira 1,440 minit Actions sebulan, dalam peruntukan percuma 2,000 minit. Repo deployment awam menggunakan 0 minit; anda boleh mengetatkan cron jika mahu. GitHub boleh melengahkan run berjadual — gunakan **Run workflow** untuk penyegerakan segera.

**Force-sync manual (fallback):** Jika workflow tidak dapat digunakan, sandarkan repo dan `wrangler.jsonc` dahulu. Jangan jalankan `git reset --hard upstream/main` pada repo deployment kerana ia akan memadam ID resource Cloudflare; guna workflow sebagai laluan utama.
