-- 0004_language_family_accounts.sql
-- UI language preference, pending family accounts owned by an ADMIN, and
-- linkage of those accounts back to the admin who manages them.

ALTER TABLE user_settings
  ADD COLUMN language TEXT NOT NULL DEFAULT 'ms' CHECK (language IN ('ms', 'en'));

ALTER TABLE users
  ADD COLUMN is_pending INTEGER NOT NULL DEFAULT 0;

ALTER TABLE users
  ADD COLUMN family_owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_family_owner ON users(family_owner_user_id);
