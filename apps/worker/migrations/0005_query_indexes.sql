-- 0005_query_indexes.sql
-- Indexes for hot read paths: shared profiles by viewer and certificates by profile.

CREATE INDEX IF NOT EXISTS idx_profile_shares_shared_with
  ON profile_shares(shared_with_user_id);

CREATE INDEX IF NOT EXISTS idx_financing_certificates_profile
  ON financing_certificates(profile_id);
