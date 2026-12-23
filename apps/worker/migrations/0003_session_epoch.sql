-- 0003_session_epoch.sql
-- Session epoch lets password changes and admin resets revoke existing sessions.
ALTER TABLE users ADD COLUMN session_epoch INTEGER NOT NULL DEFAULT 0;
