# Performance measurements

## 2026-12-25 — route-level code splitting and query indexes

Baseline: `pnpm build` (Vite 6.4.6).

| Change | Metric | Before | After | Verdict |
|---|---|---|---|---|
| Lazy-load all screens except App shell | Initial JS (main chunk) | 484.34 kB / 150.54 kB gzip | 402.01 kB / 131.03 kB gzip | Kept |
| Same, plus Auth + Home screens | Initial CSS (main chunk) | 62.45 kB / 10.75 kB gzip | 29.03 kB / 6.16 kB gzip | Kept |
| Same | On-demand screen chunks | 0 | 14 chunks, 0.8–12.7 kB gzip each | Kept |

Query plans from SQLite (`EXPLAIN QUERY PLAN`) on the schema with migration 0005:

| Query | Before | After |
|---|---|---|
| `profile_shares` by `shared_with_user_id` | `SCAN ps USING COVERING INDEX` | `SEARCH ps USING INDEX idx_profile_shares_shared_with` |
| `financing_certificates` by `profile_id` | `SCAN financing_certificates` | `SEARCH ... USING INDEX idx_financing_certificates_profile` |

Not changed: personal data stays uncached so balances and permissions stay fresh; no runtime profile showed a re-render or backend bottleneck worth changing.
