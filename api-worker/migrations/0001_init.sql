-- Xeon Net website backend (Cloudflare D1 / SQLite). Phase 1 tables.
-- Column names match the Django models so the export_keep.py JSON imports as it is.
-- Money is kept as TEXT with 2 decimals ("1000.00") exactly like the Django API returned it.

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL DEFAULT '',
  first_name    TEXT NOT NULL DEFAULT '',
  last_name     TEXT NOT NULL DEFAULT '',
  role          TEXT NOT NULL DEFAULT 'staff',
  phone         TEXT NOT NULL DEFAULT '',
  job_title     TEXT NOT NULL DEFAULT '',
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Only a hash of the cookie value is stored.
CREATE TABLE sessions (
  id         TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

-- Password reset / first password links (valid 3 days, single use).
CREATE TABLE password_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

-- Simple fixed-window rate limiting per key (for example "login:1.2.3.4").
CREATE TABLE rate_limits (
  key      TEXT PRIMARY KEY,
  count    INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

CREATE TABLE company_settings (
  id                    INTEGER PRIMARY KEY CHECK (id = 1),
  bank_name             TEXT NOT NULL DEFAULT '',
  account_title         TEXT NOT NULL DEFAULT '',
  account_number        TEXT NOT NULL DEFAULT '',
  iban                  TEXT NOT NULL DEFAULT '',
  other_payment         TEXT NOT NULL DEFAULT '',
  invoice_start         INTEGER NOT NULL DEFAULT 335,
  proposal_start        INTEGER NOT NULL DEFAULT 335,
  certificate_start     INTEGER NOT NULL DEFAULT 101,
  certificate_start_year INTEGER NOT NULL DEFAULT 2026,
  ceo_signature         TEXT NOT NULL DEFAULT '',
  hr_signature          TEXT NOT NULL DEFAULT '',
  email_enabled         INTEGER NOT NULL DEFAULT 1,
  sms_enabled           INTEGER NOT NULL DEFAULT 0,
  remind_days_before    INTEGER NOT NULL DEFAULT 3,
  overdue_repeat_days   INTEGER NOT NULL DEFAULT 7,
  proposal_terms        TEXT NOT NULL DEFAULT 'Prices are valid for the period shown on this proposal.',
  invoice_terms         TEXT NOT NULL DEFAULT 'Payment is due by the due date shown above.'
);
INSERT INTO company_settings (id) VALUES (1);

CREATE TABLE clients (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  company      TEXT NOT NULL DEFAULT '',
  email        TEXT NOT NULL DEFAULT '',
  phone        TEXT NOT NULL DEFAULT '',
  country      TEXT NOT NULL DEFAULT 'PK',
  address      TEXT NOT NULL DEFAULT '',
  notes        TEXT NOT NULL DEFAULT '',
  notify_email INTEGER NOT NULL DEFAULT 1,
  notify_sms   INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE documents (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_type       TEXT NOT NULL CHECK (doc_type IN ('proposal','invoice')),
  number         TEXT NOT NULL UNIQUE,
  client_id      INTEGER NOT NULL REFERENCES clients(id),
  title          TEXT NOT NULL DEFAULT '',
  issue_date     TEXT NOT NULL,
  due_date       TEXT,
  currency       TEXT NOT NULL DEFAULT 'PKR',
  discount_type  TEXT NOT NULL DEFAULT 'amount',
  discount_value TEXT NOT NULL DEFAULT '0.00',
  tax_percent    TEXT NOT NULL DEFAULT '0.00',
  status         TEXT NOT NULL DEFAULT 'draft',
  intro          TEXT NOT NULL DEFAULT '',
  scope          TEXT NOT NULL DEFAULT '',
  timeline       TEXT NOT NULL DEFAULT '',
  terms          TEXT NOT NULL DEFAULT '',
  notes          TEXT NOT NULL DEFAULT '',
  token          TEXT NOT NULL UNIQUE,
  source_id      INTEGER REFERENCES documents(id) ON DELETE SET NULL,
  sent_at        TEXT,
  accepted_at    TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_documents_client ON documents(client_id);

CREATE TABLE document_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  qty         TEXT NOT NULL DEFAULT '1.00',
  unit_price  TEXT NOT NULL DEFAULT '0.00'
);
CREATE INDEX idx_items_document ON document_items(document_id);

CREATE TABLE payments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  amount      TEXT NOT NULL,
  paid_on     TEXT NOT NULL,
  method      TEXT NOT NULL DEFAULT '',
  note        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_payments_document ON payments(document_id);

-- Certificates and letters ("Credential" in Django). `code` is the public verify code, for example XN-INT-2026-0101.
CREATE TABLE credentials (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  code        TEXT NOT NULL UNIQUE,
  holder_name TEXT NOT NULL,
  doc_type    TEXT NOT NULL DEFAULT 'Internship Completion Certificate',
  title       TEXT NOT NULL DEFAULT '',
  period      TEXT NOT NULL DEFAULT '',
  duration    TEXT NOT NULL DEFAULT '',
  start_date  TEXT,
  end_date    TEXT,
  issued_on   TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid','revoked')),
  note        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  phone      TEXT NOT NULL DEFAULT '',
  service    TEXT NOT NULL DEFAULT '',
  budget     TEXT NOT NULL DEFAULT '',
  message    TEXT NOT NULL,
  ip         TEXT,
  is_read    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE reviews (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  role       TEXT NOT NULL DEFAULT '',
  rating     INTEGER NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  text       TEXT NOT NULL,
  approved   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE subscribers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  email      TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE notification_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kind        TEXT NOT NULL DEFAULT '',
  channel     TEXT NOT NULL DEFAULT '',
  recipient   TEXT NOT NULL DEFAULT '',
  subject     TEXT NOT NULL DEFAULT '',
  body        TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT '',
  error       TEXT NOT NULL DEFAULT '',
  document_id INTEGER REFERENCES documents(id) ON DELETE SET NULL,
  client_id   INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
