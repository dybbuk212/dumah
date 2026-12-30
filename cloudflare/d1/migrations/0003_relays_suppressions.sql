CREATE TABLE IF NOT EXISTS relays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  transport TEXT NOT NULL,
  endpoint TEXT NOT NULL DEFAULT '',
  region TEXT,
  pool_name TEXT,
  auth_secret_ref TEXT NOT NULL,
  secret_ref TEXT,
  max_messages_per_second INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS suppressions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  reason TEXT NOT NULL,
  source TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(email)
);
CREATE INDEX IF NOT EXISTS idx_suppressions_email ON suppressions(email);
CREATE INDEX IF NOT EXISTS idx_suppressions_expires ON suppressions(expires_at);
CREATE TABLE IF NOT EXISTS bounce_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL,
  message_id TEXT,
  email TEXT NOT NULL,
  event_type TEXT NOT NULL,
  bounce_type TEXT,
  bounce_subtype TEXT,
  smtp_code TEXT,
  smtp_response TEXT,
  raw TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_bounce_events_email ON bounce_events(email);
ALTER TABLE domains ADD COLUMN default_relay_id INTEGER REFERENCES relays(id);
ALTER TABLE domains ADD COLUMN dkim_selector TEXT;
ALTER TABLE workspace_settings ADD COLUMN default_relay_id INTEGER REFERENCES relays(id);
ALTER TABLE workspace_settings ADD COLUMN routing TEXT NOT NULL DEFAULT '[]';
