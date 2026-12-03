-- ========================================================
-- Database Schema for Aun, Management (SQLite Version)
-- Portable single-file database: db/database.sqlite
-- Zero configuration: works everywhere without MySQL server
-- ========================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- 1. Table: cards (บัตรเครดิตและบัญชีการเงิน)
CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT DEFAULT 'credit',
  bank TEXT DEFAULT 'other',
  color TEXT DEFAULT 'gradient-ktc',
  limit_amount REAL DEFAULT 0.00,
  statement_day INTEGER DEFAULT NULL,
  due_day INTEGER DEFAULT NULL,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. Table: items (รายการใช้จ่าย ผ่อนชำระ และยอดที่คนอื่นยืม)
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL,
  name TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0.00,
  category TEXT NOT NULL DEFAULT 'personal',
  borrower TEXT DEFAULT NULL,
  due_date TEXT DEFAULT NULL,
  monthly_payment REAL DEFAULT NULL,
  current_installment INTEGER DEFAULT NULL,
  total_installments INTEGER DEFAULT NULL,
  remaining_installments INTEGER DEFAULT NULL,
  installment_info TEXT DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. Table: transactions (บันทึกรายรับ - รายจ่าย Cashflow)
CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0.00,
  category TEXT NOT NULL,
  account TEXT DEFAULT NULL,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 4. Table: projects (เป้าหมายทางการเงินและโปรเจกต์)
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'savings',
  target_amount REAL NOT NULL DEFAULT 0.00,
  current_amount REAL NOT NULL DEFAULT 0.00,
  deadline TEXT DEFAULT NULL,
  icon TEXT DEFAULT NULL,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 5. Table: keep_notes (ระบบโน๊ตบุ๊ค บันทึกช่วยจำ เช็คลิสต์ และแนบไฟล์)
CREATE TABLE IF NOT EXISTS keep_notes (
  id TEXT PRIMARY KEY,
  title TEXT DEFAULT '',
  body TEXT DEFAULT '',
  tag TEXT DEFAULT 'general',
  color TEXT DEFAULT 'default',
  pinned INTEGER DEFAULT 0,
  checklist TEXT DEFAULT '[]',
  attachments TEXT DEFAULT '[]',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 6. Table: monthly_summaries (สรุปยอดตัดรอบบิลรายเดือน)
CREATE TABLE IF NOT EXISTS monthly_summaries (
  month_key TEXT PRIMARY KEY, -- Format: YYYY-MM
  year INTEGER NOT NULL,
  month_number INTEGER NOT NULL,
  month_name_thai TEXT NOT NULL,
  year_thai INTEGER NOT NULL,
  full_label TEXT NOT NULL,
  total_due REAL DEFAULT 0.00,
  lent_due REAL DEFAULT 0.00,
  personal_due REAL DEFAULT 0.00,
  invest_due REAL DEFAULT 0.00,
  installment_due REAL DEFAULT 0.00,
  fixed_due REAL DEFAULT 0.00,
  notes TEXT,
  summary_breakdown TEXT DEFAULT '{}',
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 7. Table: system_configs (การตั้งค่าระบบ สไตล์ และธีม)
CREATE TABLE IF NOT EXISTS system_configs (
  config_key TEXT PRIMARY KEY,
  config_value TEXT NOT NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 8. Table: bank_logos (รูปภาพโลโก้ธนาคารแบบกำหนดเอง)
CREATE TABLE IF NOT EXISTS bank_logos (
  bank_id TEXT PRIMARY KEY,
  logo_base64 TEXT NOT NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_item_card_id ON items(card_id);
CREATE INDEX IF NOT EXISTS idx_item_category ON items(category);
CREATE INDEX IF NOT EXISTS idx_item_status ON items(status);
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(type);
CREATE INDEX IF NOT EXISTS idx_keep_tag ON keep_notes(tag);
CREATE INDEX IF NOT EXISTS idx_keep_pinned ON keep_notes(pinned);
