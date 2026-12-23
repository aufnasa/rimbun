# Rimbun — Implemented System Analysis

**Scope.** This analyzes the implementation, not the spec. Evidence: source review; `pnpm typecheck/test/build`; read-only live probes (`http://127.0.0.1:8787`); `/tmp/rimbun-demo`; screenshots in `ui-preview/screens/` (visual gallery: `ui-preview/index.html`). This analysis changed no app source, spec docs, server or demo data. **Paths:** worker refs under `apps/worker/src/`, web under `apps/web/src/`, engine under `packages/finance-core/src/`; others repo-relative. Spec: `README.md`, `docs/01`–`07`.

## 1. Architecture

```mermaid
flowchart LR
  UI["Browser / installed PWA<br/>React SPA + Service Worker"] -->|HTTPS: assets, /api| W
  subgraph W["Single Cloudflare Worker: rimbun"]
    A["ASSETS: apps/web/dist<br/>SPA fallback"]
    H["Hono API /api/*"]
    FC["@rimbun/finance-core"]
    H --> FC
  end
  H --> D1[("D1 rimbun-db")]
  H --> KV[("KV: secret, rate-limit, release cache")]
  H --> R2[("R2 rimbun-receipts")]
  H --> AI["Workers AI OCR"]
  H --> GH["GitHub Releases API"]
```

`apps/worker/src/index.ts` serves the SPA via `ASSETS` (SPA fallback) and mounts Hono routes under `/api/*` (`:26-48,114-119`); `wrangler.jsonc:7-36` binds D1, KV, R2, Workers AI and `APP_VERSION`/`GITHUB_REPO` (`types.ts:11-20`). `@rimbun/finance-core` is shared by Worker and SPA. `pnpm build` runs finance-core `tsc` then Vite (`main` + `sw` entries, `apps/web/vite.config.ts:14-29`). `scripts/deploy.mjs:17-55` migrates before deploy with a fresh-install fallback; `scripts/backup-d1.mjs` exports D1; `/api/system/version` caches releases 6h in KV (`index.ts:50-111`).

## 2. Module map

| Area | Key files | Responsibility |
| --- | --- | --- |
| Auth/session | `lib/{auth,crypto,rateLimit}.ts`, `routes/auth.ts` | PBKDF2, signed cookie, auth flows, invite accept. |
| RBAC/profiles/shares/transfer | `lib/auth.ts`, `routes/profiles.ts` | Ownership/share access, child profiles, transfer. |
| Ledgers/BMB | `routes/ledgers.ts`, `routes/profiles.ts`, `bmb.ts`, `lib/fiscal.ts` | CRUD, one fund per profile, FY windows, BMB. |
| Certificates | `routes/certificates.ts`, `bmb.ts`, `lib/fiscal.ts` | ASBF CRUD, active-month dividend. |
| Receipts/AI | `routes/receipts.ts`, `components/ReceiptModal.tsx`, `lib/imageCompress.ts` | Compress, R2, OCR prefill, authorised download. |
| Zakat/settings | `routes/zakat.ts`, `zakat.ts`, `pages/ZakatSettingsPage.tsx` | Class-A zakat, nisab/rate/method/theme, family/admin UI. |
| Projection | `pages/ProjectionPage.tsx`, `components/StackedAreaChart.tsx`, `projection.ts` | Client-side 1–100-year what-if, chart, CSV. |
| Admin/invites | `routes/admin.ts`, `routes/auth.ts:213-305`, `apps/worker/migrations/0002_invites.sql` | User create/activate, hashed 24h invites. |
| Service worker/update | `sw.ts`, `components/UpdateBanner.tsx`, `apps/web/public/manifest.webmanifest` | Shell cache, no silent reload, confirmed update. |
| Deploy/backup | `scripts/deploy.mjs`, `scripts/backup-d1.mjs`, `scripts/generate-icons.mjs` | Migration order, D1 backup, icons. |

## 3. Data model and flows

`apps/worker/migrations/0001_init.sql` creates 10 tables and seeds six funds (`:52-61`); `0002_invites.sql` adds `user_invites` (hashed 24h tokens); `0003_session_epoch.sql` adds `users.session_epoch` for session revocation. Tables: `users`, `profiles`, `profile_shares`, `fund_catalog`, `ledgers`, `receipts`, `transactions`, `financing_certificates`, `user_settings`, `audit_logs`, `user_invites`. Uniques: emails; ledger `(profile, fund)` (`0001:74`); share `(profile, user)` (`:37`); R2 keys (`:83`). Indexes: owner, ledger profile, `(ledger, txn_date)`, invite email (`:28,77,107`, `0002:15`). Profile/ledger deletes cascade; `transactions.receipt_id` is `ON DELETE SET NULL` (`:102`).

| Flow | Implementation |
| --- | --- |
| Transaction → BMB → dividend | POST validates and inserts (`routes/ledgers.ts:354-415`); GET recomputes `calculateBmbDividend` from all transactions (`:260-352`; `bmb.ts:113-229`); profile summaries reuse it (`routes/profiles.ts:180-209`); no auto dividend transaction. |
| Receipt → R2 → AI → form | SPA compresses (`lib/imageCompress.ts:6-53`); Worker stores `receipts/{userId}/{id}.{ext}` (`routes/receipts.ts:119-125`), runs vision OCR (`:138-156`) and validates JSON (`:37-87`); the modal prefills and links `receiptId` (`components/ReceiptModal.tsx:53-94,111-118`); failure keeps `ai_status='FAILED'`; download needs uploader or shared access (`routes/receipts.ts:173-218`). |
| Share/transfer | `getProfileAccess` maps owner/share to OWNER/VIEW_ONLY/NONE (`lib/auth.ts:114-144`); writes need OWNER; transfer changes owner, promotes CHILD→SELF and deletes shares (`routes/profiles.ts:486-498`). |

## 4. Finance engine specifics and correctness

- **BMB.** The 12-month window ends at `fyEndMonth` (`bmb.ts:81-101`); the current FY uses `fyEndDay` (`lib/fiscal.ts:15-25`). Day-1 deposits lift that month's BMB; day-2+ deposits only next month; withdrawals lower the current month's minimum; ending under RM1.00 gives RM0.00 (`bmb.ts:103-112,164-210`). Future months use conservative or monthly-target projections (`:142-162`).
- **Class B/ASBF.** Factor 0.9743 applies to BMB, certificate and projection dividends (`bmb.ts:50-51,212-217,243-246`; `projection.ts:42-45`), giving 5.85 sen for 6.00. ASBF = value × active months/12 × rate (`bmb.ts:234-247`); a start on the 1st is required to count that month (`lib/fiscal.ts:30-58`).
- **Zakat.** Only Class A counts; Class B is excluded (`zakat.ts:56-59`). HARTA taxes cash principal + dividend when nisab and haul pass; MUSTAGHALLAT taxes cash dividends; ASBF taxes net dividends at fixed 2.5% (`:46-94`). The route hard-codes cash haul `true`, uses conservative future months and owned profiles only (`routes/zakat.ts:129-139,238,251`); `arrearsRm` is unexposed.
- **Projection.** Inputs (`projection.ts:4-12`); clamps 1–100 years, applies monthly BMB, adds reinvested dividends at year-end, returns rows + CSV (`:40-122`); client-side (`pages/ProjectionPage.tsx:47-60`).
- **Correctness notes.** Docs promise automatic credit-date compounding (`docs/02-FINANCE-ENGINE.md:38-39`), but only manual `DIVIDEND_REINVEST` entries exist (X1). Future-dated current-month transactions count as actual (`bmb.ts:139-143,164`); future FYs ignore pre-entered transactions (`:146-162`); day-1 transactions are netted (`:166-180`) — verified: opening RM10,000, day-1 +RM500/−RM800 gives BMB RM9,700, not RM9,200. Input/validation gaps and unused catalog fields are in X2/X3.

## 5. Security review

- **Session/passwords.** HMAC-SHA256 token in an HttpOnly, SameSite=Lax, Secure-on-HTTPS cookie, 7-day TTL (`lib/auth.ts:7,28-46`); secret is `SESSION_SECRET` (≥16 chars) or KV-persisted (`:10-21`); each request reloads the user and checks `is_active` (`:52-81`). PBKDF2-HMAC-SHA256 uses 100k iterations, 16-byte salt and timing-safe comparison (`lib/crypto.ts:1-2,39-46,52-102`), below OWASP's 600k recommendation. Login limits 10 failures per IP+email per 15 min in KV (`lib/rateLimit.ts`; `routes/auth.ts:133-168`); setup, invite and change-password are not rate-limited.
- **Authorization.** Ownership/share checks are consistent; `/api/profiles` is scoped; admin routes require ADMIN (`routes/admin.ts:23`). Live: `/api/profiles`, `/api/admin/users` → 401; `/api/funds`, `/api/health`, `/api/auth/status`, invite and version endpoints are public. No XSS sinks; SQL is parameterised. The server-side `mustChangePassword` gap is finding b.
- **Receipts/audit/CSRF.** Receipt access is uploader-or-shared (`routes/receipts.ts:173-218`); there is no delete endpoint, R2 files orphan, the old uploader retains access after transfer, and audit coverage is selective. Responses carry no CSP, frame-ancestors/X-Frame-Options, nosniff or Referrer-Policy headers (live check; no middleware in `index.ts`), and there is no Origin check; SameSite=Lax plus JSON parsing are the only CSRF defences. Tokens are not revocable; logout clears the cookie only (`routes/auth.ts:182-185`); admin self-demotion and last-admin removal are not prevented.

## 6. Frontend and PWA

`App.tsx` renders four tabs (Ringkasan, Lejar, Unjuran, Zakat/Tetapan) plus a central "+ Resit" action, header theme toggle and bottom nav; tokens persist in `localStorage` and `user_settings` (`:16-43,83-89`). The service worker caches shell/assets, uses network-first navigation and never caches `/api/*` (`sw.ts:28-61`); it does not call `skipWaiting()` on install (`:8-14`). `UpdateBanner` registers in production, shows a banner for a `waiting` worker, sends `SKIP_WAITING` only on click and reloads on `controllerchange` (`components/UpdateBanner.tsx:11-51`). The manifest matches docs. Layout is mobile-first (`max-w-4xl`), the modal becomes a bottom sheet (`components/ReceiptModal.tsx:138-149`), and nav honours safe areas. Gaps: findings c–f and X2.

## 7. Verification evidence

| Command | Result (2026-12-23; Node v22.22.3, pnpm 10.31.0, Wrangler 4.177.0) |
| --- | --- |
| `pnpm typecheck` | Exit 0; finance-core, worker and web clean. |
| `pnpm test` | Exit 0; **14 finance-core tests** (3 files) + **8 worker API tests** = 22 passing; web has no test script. |
| `pnpm build` | Exit 0; Vite 6.4.6 built the SPA + SW: `index.html` 0.95 kB (gzip 0.49), CSS 25.57 kB (6.10), JS 320.00 kB (91.22), `sw.js` 0.86 kB (0.48). |

Live: `/api/health` 200, `/api/funds` 200 public, `/api/profiles`/`/api/admin/users` 401. Demo D1 has 2 receipts, both `ai_status='FAILED'`. Local Workers AI is unavailable: real uploads fall back; tests mock success, and `ui-preview/screens/13-receipt-ai-autofill.png` is a Playwright route-intercepted preview (capture scripts are not committed). No tests cover mustChangePassword, invites, receipt authorisation, haul logic or UI.

## 8. Findings and gaps

Severity: **High** = financial/compliance correctness or access-control weakness; **Medium** = functional/accessibility gap; **Low** = edge case, hardening or polish.

| ID | Finding | Severity | Evidence | Recommendation |
| --- | --- | --- | --- | --- |
| a | **Confirmed.** Cash zakat haul is hard-coded `true`; HARTA includes all Class-A cash; no haul UI. | High | `routes/zakat.ts:238,251`; `zakat.ts:61-65`; `pages/ZakatSettingsPage.tsx:150-168` | Track haul start, show Cukup/Belum, exclude incomplete holdings. |
| b | **Confirmed.** API never checks `mustChangePassword`; only the client overlay blocks the UI, so temp-password users keep API access. Admin resets do not revoke sessions. | Medium | `routes/admin.ts:105,205`; `App.tsx:182-186`; `lib/auth.ts:93-99` | 403 middleware while flagged; test it; revoke on reset. |
| c | **Confirmed.** The zakat KPI is the owned-workspace total even when the hero follows a selected/shared profile; VIEW_ONLY still sees "+ Muat Naik Resit" and "Urus Lejar". | Low–Medium | `App.tsx:45-61`; `pages/HomePage.tsx:24-31,120-166`; `routes/zakat.ts:136`; `ui-preview/screens/16-viewonly-home.png`, `17-viewonly-lejar.png` | Scope or hide zakat; hide write CTAs in VIEW_ONLY. |
| d | **Confirmed** at 390px: the final column is clipped; scroll containers lack affordance. | Low | `pages/LedgersPage.tsx:685-717`; `pages/ProjectionPage.tsx:242-265`; `ui-preview/screens/20-mobile-bmb-scroll.png`, `21-mobile-projection-table.png` | Compact/sticky layout or scroll hint. |
| e | **Confirmed.** Accent text is 1.43:1 on white and 1.37:1 on #FAFAFA; positive 2.13:1, negative 3.53:1, secondary 4.34:1 (dark mode 11.08:1 passes). | Medium | `theme/tokens.css:16-27`; `pages/HomePage.tsx:177`; `pages/ZakatSettingsPage.tsx:104`; `components/StackedAreaChart.tsx:88-103` | Use dark text tokens in light mode and keep yellow for fills with #181A20. |
| f | **Confirmed.** Inter is referenced but never loaded. | Low | `index.css:11` | Self-host or drop it. |
| g | **Confirmed drift.** README lists only 0001, omits `generate-icons.mjs` and names a nonexistent `src/services/`; docs omit public endpoints/API rows, call the version badge ADMIN-only, promise per-ledger projection, and show APP_VERSION 1.0.0 vs 0.1.0. | Low | `README.md:37-42`; `docs/03-ARCHITECTURE-AND-DB.md:61` vs `wrangler.jsonc:34`; `docs/04-API-AND-AI-RECEIPTS.md:7,9-31`; `docs/06-SELFHOST-RUNBOOK.md:24`; `docs/02-FINANCE-ENGINE.md:68` | Align README/docs with the implementation. |
| X1 | Automatic credit-date compounding is promised; only manual `DIVIDEND_REINVEST` posting exists. | Medium | `docs/02-FINANCE-ENGINE.md:38-39`; `routes/ledgers.ts:20`; `components/ReceiptModal.tsx:263`; `pages/LedgersPage.tsx:641` | Auto-post idempotent entries or add a credit action and document manual posting. |
| X2 | Rates and later monthly-target edits are API-only; max limits/credit dates unused; no per-ledger projection; the `includeShared` aggregate has no control. | Medium | `routes/ledgers.ts:32-37`; `pages/LedgersPage.tsx:238,535`; `pages/ProjectionPage.tsx:21-22,155-169` | Add UI fields and per-ledger projection, or trim docs. |
| X3 | BMB edge inputs: future-dated current-month transactions count; day-1 transactions netted; dates are format-validated only. | Low | `bmb.ts:139-143,164-180`; `routes/ledgers.ts:42`; examples in §4 | Filter actual months by `asOfDate`; validate calendar dates; add tests. |
| X4 | No security headers or Origin check; no session revocation; old uploader keeps receipt access; receipts are never deleted/audited; ASBF zakat ignores the configured rate and `arrearsRm` is unexposed. | Low–Medium | Live headers; no middleware in `index.ts`; `lib/crypto.ts:130-158`; `routes/receipts.ts:173-218`; `zakat.ts:67,84` | Add headers/Origin checks, session epoch, receipt lifecycle/audit, configured rate. |

## 9. How to run the demo

The instance is already running at **http://127.0.0.1:8787** with state in `/tmp/rimbun-demo`; do not start another server on 8787. Synthetic credentials: **demo@rimbun.local / RimbunDemo2026!** (ADMIN; owns Ahmad Faiz, Aisyah, Umar) and **nurul@rimbun.local / NurulDemo2026!** (USER; owns Nurul Izzati, VIEW_ONLY on Aisyah).

From the repository root:

```bash
pnpm install
pnpm build
pnpm exec wrangler d1 migrations apply DB --local --persist-to /tmp/rimbun-demo -y
pnpm exec wrangler dev --local --port 8787 --persist-to /tmp/rimbun-demo
```

Existing `/tmp/rimbun-demo` holds the demo data; an empty persist directory starts at `/setup`. Local receipt OCR falls back to the manual form; AI success is exercised only by the mocked worker test.

## 10. Resolution log (2026-12-23)

All items below were re-checked after the changes in §1–§8. Tests: `pnpm test` (22 passing) and `pnpm build` exit 0. UI changes were checked by typecheck/build only, not on a phone or in a browser.

| ID | Status | Change and evidence | Remaining |
| --- | --- | --- | --- |
| a | **Resolved** | Cash haul starts at the ledger's earliest transaction; `isHaulCompleted` in `lib/fiscal.ts` uses 354 days. Incomplete holdings get `haulCompleted=false`, are excluded from the HARTA base, and show "Belum Cukup Haul" with the haul start date in `ZakatSettingsPage`. Test: "excludes cash holdings whose haul is incomplete". | Haul start is derived from the first transaction, not a separate nisab-date field. |
| b | **Resolved** | `index.ts` blocks flagged users with `403 PASSWORD_CHANGE_REQUIRED` except status/change-password/logout/version. Migration `0003_session_epoch.sql` plus token `ep` claim revokes sessions on password change and admin reset (`auth.ts`, `admin.ts`). Tests cover the 403, re-issue, reset revocation and admin self-demotion/disable guards. | — |
| c | **Resolved** | `HomePage` detects a shared scope: hides the zakat tile (with a one-line note) and replaces write CTAs with "Lihat Lejar". | UI-only change; needs a browser/phone check. |
| d | **Resolved** | BMB and projection tables scroll horizontally with a minimum width and a mobile-only "Leret jadual ke kiri…" hint (`LedgersPage`, `ProjectionPage`). | Visual check at 390px not done in this pass. |
| e | **Resolved** | New `--accent-text` token (`#FCD535` dark, `#7A6100` light); light `--text-secondary` `#5F6877`, `--semantic-positive` `#067647`, `--semantic-negative` `#B42318`. Accent text/icon/chart text uses `--accent-text`; yellow stays for fills/buttons (`tokens.css`, `StackedAreaChart`, pages). | Contrast ratios computed from tokens; not measured in a browser. |
| f | **Resolved** | `Inter` removed from the font stack in `index.css`; system fonts are used. | — |
| g | **Resolved** | README structure/migrations/scripts and docs/02–06 aligned: manual dividend posting, haul rule, `APP_VERSION` 0.1.0, projection scope, public endpoints, security behaviour, token table, manifest `theme_color`, all-user version badge. | — |
| X1 | **Resolved (documented)** | `docs/02` now states dividends are posted manually as `DIVIDEND_REINVEST`; no auto-posting is promised. | No automatic credit-date entry exists. |
| X2 | **Partially resolved** | `LedgerSettingsSheet` in `LedgersPage` edits custom dividend rate and monthly target; unused `includeShared` state removed from `ProjectionPage`; per-ledger projection promise removed from `docs/02`. | Per-ledger projection not implemented; `max_limit_rm` and `credit_day` remain catalog-only. |
| X3 | **Resolved** | `bmb.ts` ignores future-dated transactions inside the as-of month and nets same-day day-1 transactions conservatively (RM10,000 +RM500/−RM800 → BMB RM9,700, floor RM9,200); `createTxnSchema` rejects invalid calendar dates. Tests: 2 new BMB cases + invalid date 400. | — |
| X4 | **Partially resolved** | Security headers + same-origin check on writes (`index.ts`), session revocation (above), receipt access follows the current profile owner and old uploader loses access after transfer, `DELETE /api/receipts/:id` with audit logs on upload/delete, ASBF zakat uses the configured rate. Tests: headers, cross-origin 403, receipt delete. | PBKDF2 stays at 100k iterations; setup/invite/change-password are not rate-limited; `arrearsRm` unexposed; receipt delete has no UI button; logout clears the cookie only. |
