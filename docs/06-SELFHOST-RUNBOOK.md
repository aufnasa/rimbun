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

Jika pemasangan awal menggunakan *Deploy to Cloudflare* menghasilkan *mirror repo* dengan sejarah import berasingan:

- **Pilihan A (Disyorkan):** Sambungkan Cloudflare Workers Builds terus kepada *canonical repo* (atau *fork* rasmi) untuk menghapuskan keperluan penyegerakan *mirror*.
- **Pilihan B (Kekalkan Mirror Repo):**
  1. Buat sandaran D1 dan cawangan repo semasa.
  2. Jalankan *force-sync* sekali sahaja dengan *lease*:

     ```bash
     git remote add upstream https://github.com/<canonical-owner>/rimbun.git
     git fetch upstream
     git reset --hard upstream/main
     git push origin main --force-with-lease
     ```

  3. Aktifkan *opt-in scheduled mirroring* (GitHub Actions berjadual / `workflow_dispatch`) menggunakan `GITHUB_TOKEN`. Jika terdapat perubahan dalam `.github/workflows/`, gunakan *Personal Access Token (PAT)* dengan skop `workflows` atau segerakkan fail tersebut secara manual.
