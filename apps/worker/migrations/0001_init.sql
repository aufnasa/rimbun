-- 0001_init.sql
PRAGMA foreign_keys = ON;

-- 1. Pengguna Sistem
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,       -- PBKDF2 / Scrypt dengan salt unik
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'USER')),
  must_change_password INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Profil Pelaburan (Utama & Sub-Profil Anak)
CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('SELF', 'CHILD')),
  birth_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_profiles_owner ON profiles(owner_user_id);

-- 3. Perkongsian Sub-Profil Anak (View-Only)
CREATE TABLE profile_shares (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  shared_with_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission TEXT NOT NULL DEFAULT 'VIEW_ONLY' CHECK (permission IN ('VIEW_ONLY')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(profile_id, shared_with_user_id)
);

-- 4. Katalog 6 Dana Harga Tetap (Preset Sistem)
CREATE TABLE fund_catalog (
  code TEXT PRIMARY KEY,             -- ASB, ASB2, ASB3_DIDIK, ASM, ASM2_WAWASAN, ASM3
  name TEXT NOT NULL,
  fy_end_month INTEGER NOT NULL CHECK (fy_end_month BETWEEN 1 AND 12),
  fy_end_day INTEGER NOT NULL CHECK (fy_end_day BETWEEN 1 AND 31),
  credit_month INTEGER NOT NULL CHECK (credit_month BETWEEN 1 AND 12),
  credit_day INTEGER NOT NULL CHECK (credit_day BETWEEN 1 AND 31),
  max_limit_rm REAL,
  default_dividend_rate REAL NOT NULL
);

-- Seed 6 default fixed-price fund presets (FY2026)
INSERT OR IGNORE INTO fund_catalog
  (code, name, fy_end_month, fy_end_day, credit_month, credit_day, max_limit_rm, default_dividend_rate)
VALUES
  ('ASB', 'Amanah Saham Bumiputera', 12, 31, 1, 1, 300000, 6.00),
  ('ASB2', 'Amanah Saham Bumiputera 2', 3, 31, 4, 1, 300000, 5.50),
  ('ASB3_DIDIK', 'Amanah Saham Bumiputera 3 Didik', 6, 30, 7, 1, NULL, 5.50),
  ('ASM', 'Amanah Saham Malaysia', 3, 31, 4, 1, NULL, 5.00),
  ('ASM2_WAWASAN', 'Amanah Saham Malaysia 2 - Wawasan', 8, 31, 9, 1, NULL, 5.00),
  ('ASM3', 'Amanah Saham Malaysia 3', 9, 30, 10, 1, NULL, 5.00);

-- 5. Lejar Dana Pengguna (Had 1 lejar per dana bagi setiap profil)
CREATE TABLE ledgers (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  fund_code TEXT NOT NULL REFERENCES fund_catalog(code),
  account_number_masked TEXT,
  zakat_class TEXT NOT NULL DEFAULT 'A' CHECK (zakat_class IN ('A', 'B')),
  custom_dividend_rate REAL,
  monthly_target_rm REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(profile_id, fund_code)
);

CREATE INDEX idx_ledgers_profile ON ledgers(profile_id);

-- 6. Fail Resit (Metadata R2 & Hasil Ekstraksi Workers AI)
CREATE TABLE receipts (
  id TEXT PRIMARY KEY,
  uploaded_by_user_id TEXT NOT NULL REFERENCES users(id),
  r2_object_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  ai_extracted_json TEXT,
  ai_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (ai_status IN ('PENDING', 'SUCCESS', 'FAILED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 7. Transaksi Lejar
CREATE TABLE transactions (
  id TEXT PRIMARY KEY,
  ledger_id TEXT NOT NULL REFERENCES ledgers(id) ON DELETE CASCADE,
  txn_type TEXT NOT NULL CHECK (
    txn_type IN ('DEPOSIT', 'WITHDRAWAL', 'ZAKAT_PAYMENT', 'DIVIDEND_REINVEST', 'OPENING_BALANCE')
  ),
  amount_rm REAL NOT NULL CHECK (amount_rm > 0),
  txn_date TEXT NOT NULL,            -- Format ISO YYYY-MM-DD (kritikal untuk logik 1hb)
  reference_no TEXT,
  notes TEXT,
  receipt_id TEXT REFERENCES receipts(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_txns_ledger_date ON transactions(ledger_id, txn_date);

-- 8. Sijil Pembiayaan / ASBF (Skop Ringkas: Nilai Sijil & Dividen)
CREATE TABLE financing_certificates (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  fund_code TEXT NOT NULL REFERENCES fund_catalog(code),
  label TEXT NOT NULL,
  certificate_value_rm REAL NOT NULL CHECK (certificate_value_rm > 0),
  start_date TEXT NOT NULL,
  zakat_class TEXT NOT NULL DEFAULT 'A' CHECK (zakat_class IN ('A', 'B')),
  custom_dividend_rate REAL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9. Tetapan Zakat & Keutamaan Pengguna
CREATE TABLE user_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark', 'light')),
  zakat_nisab_rm REAL NOT NULL DEFAULT 38748.00,
  zakat_rate_pct REAL NOT NULL DEFAULT 2.50,
  zakat_method TEXT NOT NULL DEFAULT 'HARTA' CHECK (zakat_method IN ('HARTA', 'MUSTAGHALLAT')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 10. Log Audit
CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  target_id TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
